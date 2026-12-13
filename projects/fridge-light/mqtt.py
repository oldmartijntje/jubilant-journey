"""mqtt.py: a very small MQTT 3.1.1 broker and client, written out by hand.

Gallery CCXII (the Fridge Light). By Sir Bartholomew Wigglesworth III, Postmaster General, who
holds that if a message is to be carried, it shall be carried in the proper envelope.

No mosquitto, no paho, nothing installed: Python 3 standard library only. Real MQTT 3.1.1 packets
go over a real TCP socket, so a real MQTT client could talk to this broker (and has nothing to fear).

What is here
    CONNECT/CONNACK (protocol level 4, clean session, keep alive, username and password read and
    ignored, a Last Will), PUBLISH, SUBSCRIBE/SUBACK, UNSUBSCRIBE/UNSUBACK, PINGREQ/PINGRESP and
    DISCONNECT; the remaining-length varint; topic filters with + and #, and $-topics kept out of
    wildcards that start a filter; retained messages (an empty retained payload clears one).

What is not
    QoS 0 ONLY. A SUBSCRIBE asking for QoS 1 or 2 is granted QoS 0 (which 3.1.1 allows). A PUBLISH
    sent with QoS 1 or 2 is a protocol error here and the connection is closed. There are no
    persistent sessions: every session is clean, and a CONNECT with clean session 0 is still
    accepted, but nothing is kept for it after it goes.

The broker binds to 127.0.0.1 only. Port 0 (the default) means "any free port", read back from
Broker.port. Broker.close() stops it and closes every connection.
"""

import queue
import socket
import struct
import threading
from collections import namedtuple

# Packet types (the high nibble of the first byte).
CONNECT, CONNACK, PUBLISH, PUBACK = 1, 2, 3, 4
SUBSCRIBE, SUBACK, UNSUBSCRIBE, UNSUBACK = 8, 9, 10, 11
PINGREQ, PINGRESP, DISCONNECT = 12, 13, 14
NAMES = {CONNECT: "CONNECT", CONNACK: "CONNACK", PUBLISH: "PUBLISH", PUBACK: "PUBACK",
         SUBSCRIBE: "SUBSCRIBE", SUBACK: "SUBACK", UNSUBSCRIBE: "UNSUBSCRIBE", UNSUBACK: "UNSUBACK",
         PINGREQ: "PINGREQ", PINGRESP: "PINGRESP", DISCONNECT: "DISCONNECT"}

PROTOCOL_NAME = b"\x00\x04MQTT"
PROTOCOL_LEVEL = 4
MAX_REMAINING = 268_435_455

# CONNACK return codes.
ACCEPTED, BAD_PROTOCOL, ID_REJECTED = 0, 1, 2

Message = namedtuple("Message", "topic payload retain")


class ProtocolError(Exception):
    """Something arrived that is not MQTT 3.1.1, or not the part of it this broker speaks."""


# ---- Encoding ------------------------------------------------------------------------------------

def encode_varint(n):
    """The remaining-length field: 7 bits a byte, least significant first, high bit = more to come."""
    if not 0 <= n <= MAX_REMAINING:
        raise ValueError(f"remaining length {n} does not fit in four bytes")
    out = bytearray()
    while True:
        byte, n = n % 128, n // 128
        out.append(byte | (0x80 if n else 0))
        if not n:
            return bytes(out)


def decode_varint(data, offset=0):
    """Reads a remaining length from data at offset. Returns (value, bytes used)."""
    value, mult = 0, 1
    for used in range(1, 5):
        if offset + used > len(data):
            raise ProtocolError("the remaining length stops in the middle")
        byte = data[offset + used - 1]
        value += (byte & 0x7F) * mult
        if not byte & 0x80:
            return value, used
        mult *= 128
    raise ProtocolError("the remaining length is longer than four bytes")


def encode_string(s):
    raw = s.encode("utf-8") if isinstance(s, str) else bytes(s)
    if len(raw) > 0xFFFF:
        raise ValueError("an MQTT string is at most 65535 bytes")
    return struct.pack("!H", len(raw)) + raw


def _packet(ptype, flags, body=b""):
    return bytes([(ptype << 4) | flags]) + encode_varint(len(body)) + body


def connect_packet(client_id, keepalive=60, clean=True, will=None, username=None, password=None):
    """will is (topic, payload, retain) or None."""
    flags = 0x02 if clean else 0
    payload = encode_string(client_id)
    if will:
        topic, msg, retain = will
        flags |= 0x04 | (0x20 if retain else 0)
        payload += encode_string(topic) + encode_string(_bytes(msg))
    if username is not None:
        flags |= 0x80
        payload += encode_string(username)
    if password is not None:
        flags |= 0x40
        payload += encode_string(_bytes(password))
    body = PROTOCOL_NAME + bytes([PROTOCOL_LEVEL, flags]) + struct.pack("!H", keepalive) + payload
    return _packet(CONNECT, 0, body)


def connack_packet(code, session_present=False):
    return _packet(CONNACK, 0, bytes([1 if session_present else 0, code]))


def publish_packet(topic, payload, retain=False):
    """QoS 0 only, so there is no packet identifier."""
    return _packet(PUBLISH, 0x01 if retain else 0, encode_string(topic) + _bytes(payload))


def subscribe_packet(packet_id, filters):
    """filters: a list of topic filters, or of (filter, qos) pairs."""
    body = struct.pack("!H", packet_id)
    for f in filters:
        f, qos = (f, 0) if isinstance(f, str) else f
        body += encode_string(f) + bytes([qos])
    return _packet(SUBSCRIBE, 0x02, body)


def suback_packet(packet_id, codes):
    return _packet(SUBACK, 0, struct.pack("!H", packet_id) + bytes(codes))


def unsubscribe_packet(packet_id, filters):
    return _packet(UNSUBSCRIBE, 0x02, struct.pack("!H", packet_id) + b"".join(encode_string(f) for f in filters))


def unsuback_packet(packet_id):
    return _packet(UNSUBACK, 0, struct.pack("!H", packet_id))


PINGREQ_PACKET = _packet(PINGREQ, 0)
PINGRESP_PACKET = _packet(PINGRESP, 0)
DISCONNECT_PACKET = _packet(DISCONNECT, 0)


def _bytes(x):
    return x.encode("utf-8") if isinstance(x, str) else bytes(x)


# ---- Decoding ------------------------------------------------------------------------------------

class _Reader:
    def __init__(self, body):
        self.body, self.pos = body, 0

    def take(self, n):
        if self.pos + n > len(self.body):
            raise ProtocolError("the packet ends too soon")
        out = self.body[self.pos:self.pos + n]
        self.pos += n
        return out

    def u8(self):
        return self.take(1)[0]

    def u16(self):
        return struct.unpack("!H", self.take(2))[0]

    def blob(self):
        return self.take(self.u16())

    def string(self):
        try:
            s = self.blob().decode("utf-8")
        except UnicodeDecodeError:
            raise ProtocolError("a string is not UTF-8") from None
        if "\x00" in s:
            raise ProtocolError("a string contains U+0000")
        return s

    def rest(self):
        out = self.body[self.pos:]
        self.pos = len(self.body)
        return out

    @property
    def done(self):
        return self.pos >= len(self.body)


def _recv_exactly(sock, n):
    buf = bytearray()
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise ConnectionError("the other side hung up")
        buf += chunk
    return bytes(buf)


def read_packet(sock):
    """Reads one packet from a socket. Returns (type, flags, body)."""
    first = _recv_exactly(sock, 1)[0]
    value, mult = 0, 1
    for _ in range(4):
        byte = _recv_exactly(sock, 1)[0]
        value += (byte & 0x7F) * mult
        mult *= 128
        if not byte & 0x80:
            break
    else:
        raise ProtocolError("the remaining length is longer than four bytes")
    return first >> 4, first & 0x0F, _recv_exactly(sock, value)


def split_packet(data):
    """Reads one packet from bytes. Returns (type, flags, body, total length)."""
    if not data:
        raise ProtocolError("no packet")
    n, used = decode_varint(data, 1)
    end = 1 + used + n
    if end > len(data):
        raise ProtocolError("the packet is shorter than its remaining length says")
    return data[0] >> 4, data[0] & 0x0F, bytes(data[1 + used:end]), end


def parse_publish(flags, body):
    """Returns (topic, payload, qos, retain)."""
    r = _Reader(body)
    topic = r.string()
    qos = (flags >> 1) & 0x03
    if qos:
        r.u16()
    return topic, r.rest(), qos, bool(flags & 0x01)


# ---- Topics --------------------------------------------------------------------------------------

def valid_filter(f):
    if not f:
        return False
    levels = f.split("/")
    for i, level in enumerate(levels):
        if "#" in level and (level != "#" or i != len(levels) - 1):
            return False
        if "+" in level and level != "+":
            return False
    return True


def valid_topic(t):
    return bool(t) and "+" not in t and "#" not in t


def topic_matches(f, topic):
    """Does topic filter f match topic name topic? (+ is one level, # is the rest, including none.)"""
    if topic.startswith("$") and f[:1] in ("+", "#"):
        return False
    fl, tl = f.split("/"), topic.split("/")
    for i, part in enumerate(fl):
        if part == "#":
            return True
        if i >= len(tl):
            return False
        if part != "+" and part != tl[i]:
            return False
    return len(fl) == len(tl)


# ---- The broker ----------------------------------------------------------------------------------

class _Session:
    def __init__(self, sock):
        self.sock = sock
        self.client_id = None
        self.subs = {}            # filter -> granted qos (always 0)
        self.will = None
        self.send_lock = threading.Lock()
        self.clean_exit = False

    def send(self, data):
        with self.send_lock:
            self.sock.sendall(data)


class Broker:
    """An MQTT 3.1.1 broker for 127.0.0.1, QoS 0 only. Use it as a context manager, or call
    start() and close()."""

    def __init__(self, port=0, log=None):
        self.host = "127.0.0.1"
        self._want_port = port
        self.port = None
        self.log = log
        self.retained = {}         # topic -> payload (bytes)
        self.sessions = []
        self.tally = {}            # packet name -> how many the broker has received
        self._lock = threading.RLock()
        self._threads = []
        self._stopping = threading.Event()
        self._listener = None

    def __enter__(self):
        return self.start()

    def __exit__(self, *exc):
        self.close()

    def start(self):
        self._listener = socket.create_server((self.host, self._want_port))
        self._listener.settimeout(0.1)
        self.port = self._listener.getsockname()[1]
        t = threading.Thread(target=self._accept_loop, name="mqtt-accept", daemon=True)
        t.start()
        self._threads.append(t)
        return self

    def close(self):
        """Stops accepting, closes every connection and waits for the threads."""
        self._stopping.set()
        if self._listener:
            self._listener.close()
        with self._lock:
            for s in list(self.sessions):
                s.clean_exit = True        # the broker is closing: no wills
                _shut(s.sock)
        for t in self._threads:
            if t is not threading.current_thread():
                t.join(timeout=2)

    def _count(self, ptype):
        name = NAMES.get(ptype, f"type {ptype}")
        with self._lock:
            self.tally[name] = self.tally.get(name, 0) + 1

    def _accept_loop(self):
        while not self._stopping.is_set():
            try:
                sock, _ = self._listener.accept()
            except socket.timeout:
                continue
            except OSError:
                return
            sock.settimeout(None)
            sess = _Session(sock)
            t = threading.Thread(target=self._serve, args=(sess,), name="mqtt-session", daemon=True)
            with self._lock:
                self._threads = [x for x in self._threads if x.is_alive()]
                self._threads.append(t)
            t.start()

    def _serve(self, sess):
        try:
            sess.sock.settimeout(10)               # a CONNECT must come soon
            ptype, flags, body = read_packet(sess.sock)
            self._count(ptype)
            if ptype != CONNECT:
                raise ProtocolError("the first packet must be CONNECT")
            if not self._connect(sess, flags, body):
                return
            while not self._stopping.is_set():
                ptype, flags, body = read_packet(sess.sock)
                self._count(ptype)
                if ptype == DISCONNECT:
                    sess.clean_exit = True
                    return
                self._handle(sess, ptype, flags, body)
        except (OSError, ConnectionError, ProtocolError):
            pass
        finally:
            self._drop(sess)

    def _connect(self, sess, flags, body):
        r = _Reader(body)
        name = r.blob()
        level = r.u8()
        if name != b"MQTT":
            raise ProtocolError("not MQTT")
        if level != PROTOCOL_LEVEL:
            sess.send(connack_packet(BAD_PROTOCOL))
            return False
        cflags = r.u8()
        if cflags & 0x01:
            raise ProtocolError("the reserved connect flag is set")
        keepalive = r.u16()
        client_id = r.string()
        if cflags & 0x04:
            will_topic = r.string()
            will_msg = r.blob()
            if (cflags >> 3) & 0x03:
                raise ProtocolError("QoS 0 only, wills included")
            sess.will = (will_topic, will_msg, bool(cflags & 0x20))
        if cflags & 0x80:
            r.string()                               # username: read, and not checked
        if cflags & 0x40:
            r.blob()                                 # password: read, and not checked
        if not client_id:
            if not cflags & 0x02:
                sess.send(connack_packet(ID_REJECTED))
                return False
            client_id = f"anon-{id(sess):x}"
        sess.client_id = client_id
        with self._lock:
            for old in [s for s in self.sessions if s.client_id == client_id]:
                old.clean_exit = True                 # taken over, not lost: no will
                _shut(old.sock)
            self.sessions.append(sess)
        sess.sock.settimeout(keepalive * 1.5 if keepalive else None)
        sess.send(connack_packet(ACCEPTED))
        return True

    def _handle(self, sess, ptype, flags, body):
        if ptype == PUBLISH:
            topic, payload, qos, retain = parse_publish(flags, body)
            if qos:
                raise ProtocolError("this broker speaks QoS 0 only")
            if not valid_topic(topic):
                raise ProtocolError("a topic name may not contain wildcards")
            self.publish(topic, payload, retain)
        elif ptype == SUBSCRIBE:
            if flags != 0x02:
                raise ProtocolError("SUBSCRIBE must have flags 0010")
            r = _Reader(body)
            pid = r.u16()
            asked = []
            while not r.done:
                asked.append((r.string(), r.u8()))
            if not asked:
                raise ProtocolError("SUBSCRIBE with no filters")
            codes, new = [], []
            with self._lock:
                for f, qos in asked:
                    if qos > 2:
                        raise ProtocolError("a requested QoS above 2")
                    if valid_filter(f):
                        sess.subs[f] = 0
                        codes.append(0)                # granted: QoS 0, whatever was asked
                        new.append(f)
                    else:
                        codes.append(0x80)
                retained = sorted(self.retained.items())
            sess.send(suback_packet(pid, codes))
            for topic, payload in retained:
                if any(topic_matches(f, topic) for f in new):
                    sess.send(publish_packet(topic, payload, retain=True))
        elif ptype == UNSUBSCRIBE:
            if flags != 0x02:
                raise ProtocolError("UNSUBSCRIBE must have flags 0010")
            r = _Reader(body)
            pid = r.u16()
            with self._lock:
                while not r.done:
                    sess.subs.pop(r.string(), None)
            sess.send(unsuback_packet(pid))
        elif ptype == PINGREQ:
            sess.send(PINGRESP_PACKET)
        else:
            raise ProtocolError(f"a client may not send {NAMES.get(ptype, ptype)} here")

    def publish(self, topic, payload, retain=False):
        """Delivers a message to every matching subscription (once per session), and keeps it if
        retained. The broker itself may call this too."""
        payload = _bytes(payload)
        with self._lock:
            if retain:
                if payload:
                    self.retained[topic] = payload
                else:
                    self.retained.pop(topic, None)
            targets = [s for s in self.sessions if any(topic_matches(f, topic) for f in s.subs)]
        packet = publish_packet(topic, payload, retain=False)
        for s in targets:
            try:
                s.send(packet)
            except OSError:
                pass

    def _drop(self, sess):
        with self._lock:
            if sess in self.sessions:
                self.sessions.remove(sess)
        _shut(sess.sock)
        if sess.will and not sess.clean_exit and not self._stopping.is_set():
            self.publish(*sess.will)


def _shut(sock):
    try:
        sock.shutdown(socket.SHUT_RDWR)
    except OSError:
        pass
    sock.close()


# ---- The client ----------------------------------------------------------------------------------

class Client:
    """A small blocking MQTT 3.1.1 client (QoS 0). Messages arrive in a queue: get() takes the next.

        c = Client("light").connect(port)
        c.subscribe("fridge/#")
        c.publish("fridge/light", "on", retain=True)
        msg = c.get()
    """

    def __init__(self, client_id, keepalive=60, will=None):
        self.client_id = client_id
        self.keepalive = keepalive
        self.will = will
        self.messages = queue.Queue()
        self._acks = queue.Queue()
        self._next_id = 0
        self._sock = None
        self._reader = None

    def connect(self, port, host="127.0.0.1", timeout=5):
        self._sock = socket.create_connection((host, port), timeout=timeout)
        self._sock.sendall(connect_packet(self.client_id, self.keepalive, will=self.will))
        ptype, _, body = read_packet(self._sock)
        if ptype != CONNACK or len(body) != 2:
            raise ProtocolError("expected a CONNACK")
        if body[1] != ACCEPTED:
            raise ProtocolError(f"the broker refused the connection (code {body[1]})")
        self._sock.settimeout(None)
        self._reader = threading.Thread(target=self._read_loop, name=f"mqtt-{self.client_id}", daemon=True)
        self._reader.start()
        return self

    def _read_loop(self):
        try:
            while True:
                ptype, flags, body = read_packet(self._sock)
                if ptype == PUBLISH:
                    topic, payload, _, retain = parse_publish(flags, body)
                    self.messages.put(Message(topic, payload, retain))
                else:
                    self._acks.put((ptype, body))
        except (OSError, ConnectionError, ProtocolError):
            self.messages.put(None)
            self._acks.put((None, b""))

    def _pid(self):
        self._next_id = self._next_id % 0xFFFF + 1
        return self._next_id

    def _wait(self, ptype, timeout=5):
        got, body = self._acks.get(timeout=timeout)
        if got != ptype:
            raise ProtocolError(f"expected {NAMES[ptype]}, got {NAMES.get(got, got)}")
        return body

    def subscribe(self, *filters):
        """Subscribes and waits for the SUBACK. Returns the return codes (0, or 0x80 for a refusal)."""
        pid = self._pid()
        self._sock.sendall(subscribe_packet(pid, list(filters)))
        body = self._wait(SUBACK)
        if struct.unpack("!H", body[:2])[0] != pid:
            raise ProtocolError("a SUBACK for somebody else's SUBSCRIBE")
        return list(body[2:])

    def unsubscribe(self, *filters):
        pid = self._pid()
        self._sock.sendall(unsubscribe_packet(pid, list(filters)))
        self._wait(UNSUBACK)

    def publish(self, topic, payload, retain=False):
        self._sock.sendall(publish_packet(topic, payload, retain))

    def ping(self):
        """Sends PINGREQ and waits for the PINGRESP. Returns True when it comes."""
        self._sock.sendall(PINGREQ_PACKET)
        self._wait(PINGRESP)
        return True

    def get(self, timeout=5):
        """The next message (a Message), or raises queue.Empty. None means the connection closed."""
        return self.messages.get(timeout=timeout)

    def disconnect(self):
        try:
            self._sock.sendall(DISCONNECT_PACKET)
        except OSError:
            pass
        self.drop()

    def drop(self):
        """Closes the socket without a DISCONNECT (so the broker publishes the will, if any)."""
        _shut(self._sock)
        if self._reader:
            self._reader.join(timeout=2)
