"""Tests for mqtt.py, the hand-written MQTT 3.1.1 broker and client.

    python3 -m unittest discover -s projects/fridge-light

Every broker here starts on 127.0.0.1 with port 0, so the operating system picks a free port.
"""

import os
import queue
import socket
import sys
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mqtt  # noqa: E402


def raw(port):
    s = socket.create_connection(("127.0.0.1", port), timeout=3)
    return s


def recv_packet(sock):
    t, f, body = mqtt.read_packet(sock)
    return bytes([(t << 4) | f]) + mqtt.encode_varint(len(body)) + body


def closed(sock):
    """True if the broker has hung up on this socket."""
    try:
        return sock.recv(1) == b""
    except (ConnectionError, socket.timeout):
        return True


class Encoding(unittest.TestCase):
    def test_remaining_length_examples_from_the_spec(self):
        for n, enc in [(0, "00"), (127, "7f"), (128, "8001"), (16383, "ff7f"), (16384, "808001"),
                       (2097151, "ffff7f"), (2097152, "80808001"), (268435455, "ffffff7f")]:
            self.assertEqual(mqtt.encode_varint(n).hex(), enc, n)
            self.assertEqual(mqtt.decode_varint(bytes.fromhex(enc)), (n, len(enc) // 2))

    def test_remaining_length_limits(self):
        with self.assertRaises(ValueError):
            mqtt.encode_varint(268435456)
        with self.assertRaises(ValueError):
            mqtt.encode_varint(-1)
        with self.assertRaises(mqtt.ProtocolError):
            mqtt.decode_varint(bytes.fromhex("ffffffff7f"))
        with self.assertRaises(mqtt.ProtocolError):
            mqtt.decode_varint(bytes.fromhex("ff"))

    def test_connect_packet_bytes(self):
        p = mqtt.connect_packet("light", keepalive=60)
        self.assertEqual(p.hex(), "10" + "11" + "00044d515454" + "04" + "02" + "003c" + "0005" + b"light".hex())

    def test_connect_flags_for_will_username_and_password(self):
        p = mqtt.connect_packet("x", will=("w/t", "bye", True), username="u", password="p")
        self.assertEqual(p[9], 0x02 | 0x04 | 0x20 | 0x80 | 0x40)

    def test_publish_packet_bytes(self):
        self.assertEqual(mqtt.publish_packet("a/b", "hi").hex(), "30" + "07" + "0003612f62" + "6869")
        self.assertEqual(mqtt.publish_packet("a/b", "hi", retain=True)[0], 0x31)
        t, f, body, n = mqtt.split_packet(mqtt.publish_packet("a/b", b"\x00\xff"))
        self.assertEqual((t, f, n), (mqtt.PUBLISH, 0, 9))
        self.assertEqual(mqtt.parse_publish(f, body), ("a/b", b"\x00\xff", 0, False))

    def test_a_long_publish_uses_a_two_byte_length(self):
        p = mqtt.publish_packet("t", "x" * 200)
        self.assertEqual(p[1:3], mqtt.encode_varint(203))
        self.assertEqual(mqtt.split_packet(p)[3], len(p))

    def test_subscribe_unsubscribe_and_the_small_packets(self):
        self.assertEqual(mqtt.subscribe_packet(7, ["a/#"]).hex(), "82" + "08" + "0007" + "0003612f23" + "00")
        self.assertEqual(mqtt.unsubscribe_packet(7, ["a/#"]).hex(), "a2" + "07" + "0007" + "0003612f23")
        self.assertEqual(mqtt.suback_packet(7, [0, 0x80]).hex(), "9004000700" + "80")
        self.assertEqual(mqtt.connack_packet(0).hex(), "20020000")
        self.assertEqual(mqtt.PINGREQ_PACKET.hex(), "c000")
        self.assertEqual(mqtt.PINGRESP_PACKET.hex(), "d000")
        self.assertEqual(mqtt.DISCONNECT_PACKET.hex(), "e000")


class Topics(unittest.TestCase):
    def test_matching(self):
        yes = [("fridge/#", "fridge/milk"), ("fridge/#", "fridge"), ("#", "fridge/light/thoughts"),
               ("fridge/+", "fridge/milk"), ("+/+", "fridge/milk"), ("fridge/+/soup", "fridge/leftovers/soup"),
               ("fridge/milk", "fridge/milk"), ("+", "fridge"), ("$SYS/#", "$SYS/uptime")]
        no = [("fridge/+", "fridge/leftovers/soup"), ("fridge/milk", "fridge/milk/old"),
              ("fridge/+", "fridge"), ("#", "$SYS/uptime"), ("+/uptime", "$SYS/uptime"),
              ("Fridge/#", "fridge/milk")]
        for f, t in yes:
            self.assertTrue(mqtt.topic_matches(f, t), (f, t))
        for f, t in no:
            self.assertFalse(mqtt.topic_matches(f, t), (f, t))

    def test_valid_filters_and_topics(self):
        for f in ("#", "+", "a/#", "a/+/b", "+/+", "/"):
            self.assertTrue(mqtt.valid_filter(f), f)
        for f in ("", "a#", "a/#/b", "a+", "a/b+/c", "##"):
            self.assertFalse(mqtt.valid_filter(f), f)
        self.assertTrue(mqtt.valid_topic("fridge/milk"))
        for t in ("", "fridge/#", "fridge/+"):
            self.assertFalse(mqtt.valid_topic(t), t)


class BrokerOnTheWire(unittest.TestCase):
    """Raw bytes over a real socket, with no help from mqtt.Client."""

    def setUp(self):
        self.broker = mqtt.Broker().start()
        self.socks = []

    def tearDown(self):
        for s in self.socks:
            s.close()
        self.broker.close()

    def sock(self):
        s = raw(self.broker.port)
        self.socks.append(s)
        return s

    def test_binds_to_loopback_on_a_runtime_port(self):
        self.assertEqual(self.broker.host, "127.0.0.1")
        self.assertGreater(self.broker.port, 0)
        self.assertEqual(self.broker._listener.getsockname()[0], "127.0.0.1")

    def test_connect_gets_connack(self):
        s = self.sock()
        s.sendall(mqtt.connect_packet("raw"))
        self.assertEqual(recv_packet(s).hex(), "20020000")

    def test_wrong_protocol_level_is_refused_with_code_1(self):
        s = self.sock()
        s.sendall(bytes.fromhex("100d00044d515454" + "05" + "02003c" + "0001") + b"x")
        self.assertEqual(recv_packet(s).hex(), "20020001")
        self.assertTrue(closed(s))

    def test_empty_client_id_needs_a_clean_session(self):
        s = self.sock()
        s.sendall(mqtt.connect_packet("", clean=False))
        self.assertEqual(recv_packet(s).hex(), "20020002")
        s2 = self.sock()
        s2.sendall(mqtt.connect_packet("", clean=True))
        self.assertEqual(recv_packet(s2).hex(), "20020000")

    def test_first_packet_must_be_connect(self):
        s = self.sock()
        s.sendall(mqtt.PINGREQ_PACKET)
        self.assertTrue(closed(s))

    def test_ping(self):
        s = self.sock()
        s.sendall(mqtt.connect_packet("pinger"))
        recv_packet(s)
        s.sendall(mqtt.PINGREQ_PACKET)
        self.assertEqual(recv_packet(s).hex(), "d000")

    def test_subscribe_then_retained_then_live(self):
        pub = self.sock()
        pub.sendall(mqtt.connect_packet("pub"))
        recv_packet(pub)
        pub.sendall(mqtt.publish_packet("fridge/door", "closed", retain=True))
        pub.sendall(mqtt.PINGREQ_PACKET)               # once PINGRESP is back, the PUBLISH has been handled
        recv_packet(pub)
        sub = self.sock()
        sub.sendall(mqtt.connect_packet("sub"))
        recv_packet(sub)
        sub.sendall(mqtt.subscribe_packet(1, [("fridge/#", 1), ("bad/#/x", 0)]))
        self.assertEqual(recv_packet(sub).hex(), "9004000100" + "80")     # QoS 1 asked, QoS 0 granted
        self.assertEqual(recv_packet(sub), mqtt.publish_packet("fridge/door", "closed", retain=True))
        pub.sendall(mqtt.publish_packet("fridge/milk", "still milk", retain=True))
        self.assertEqual(recv_packet(sub), mqtt.publish_packet("fridge/milk", "still milk"))   # live: retain 0

    def test_qos_1_publish_closes_the_connection(self):
        s = self.sock()
        s.sendall(mqtt.connect_packet("greedy"))
        recv_packet(s)
        s.sendall(bytes([0x32]) + mqtt.encode_varint(7) + mqtt.encode_string("a") + b"\x00\x01hi")
        self.assertTrue(closed(s))

    def test_wildcard_in_a_topic_name_closes_the_connection(self):
        s = self.sock()
        s.sendall(mqtt.connect_packet("wild"))
        recv_packet(s)
        s.sendall(mqtt.publish_packet("fridge/#", "x"))
        self.assertTrue(closed(s))

    def test_subscribe_with_wrong_flags_closes_the_connection(self):
        s = self.sock()
        s.sendall(mqtt.connect_packet("flags"))
        recv_packet(s)
        p = bytearray(mqtt.subscribe_packet(1, ["a"]))
        p[0] = 0x80
        s.sendall(bytes(p))
        self.assertTrue(closed(s))

    def test_unsubscribe(self):
        s = self.sock()
        s.sendall(mqtt.connect_packet("u"))
        recv_packet(s)
        s.sendall(mqtt.subscribe_packet(3, ["a"]))
        recv_packet(s)
        s.sendall(mqtt.unsubscribe_packet(4, ["a"]))
        self.assertEqual(recv_packet(s).hex(), "b0020004")
        self.assertEqual(self.broker.sessions[0].subs, {})


class BrokerAndClient(unittest.TestCase):
    def setUp(self):
        self.broker = mqtt.Broker().start()
        self.clients = []

    def tearDown(self):
        for c in self.clients:
            try:
                c.drop()
            except OSError:
                pass
        self.broker.close()

    def client(self, name, **kw):
        c = mqtt.Client(name, **kw).connect(self.broker.port)
        self.clients.append(c)
        return c

    def test_publish_reaches_matching_subscribers_once(self):
        a, b = self.client("a"), self.client("b")
        a.subscribe("fridge/#", "fridge/milk")
        a.publish("fridge/milk", "hello")
        self.assertEqual(a.get(), mqtt.Message("fridge/milk", b"hello", False))   # a hears itself, once
        b.publish("elsewhere", "nope")
        b.publish("fridge/butter", "firm")
        self.assertEqual(a.get().topic, "fridge/butter")
        with self.assertRaises(queue.Empty):
            a.get(timeout=0.2)

    def test_retained_message_is_kept_and_cleared_by_an_empty_one(self):
        a = self.client("a")
        a.publish("fridge/back-of-the-shelf/2019", "the jam is behind the pickles", retain=True)
        a.ping()
        self.assertIn("fridge/back-of-the-shelf/2019", self.broker.retained)
        b = self.client("b")
        b.subscribe("#")
        m = b.get()
        self.assertEqual((m.topic, m.retain), ("fridge/back-of-the-shelf/2019", True))
        a.publish("fridge/back-of-the-shelf/2019", "", retain=True)
        self.assertEqual(b.get().payload, b"")
        c = self.client("c")
        c.subscribe("#")
        with self.assertRaises(queue.Empty):
            c.get(timeout=0.2)

    def test_will_on_a_lost_connection_but_not_on_disconnect(self):
        watcher = self.client("watcher")
        watcher.subscribe("fridge/light")
        lost = self.client("lost", will=("fridge/light", "the bulb has gone", False))
        lost.drop()
        self.assertEqual(watcher.get().payload, b"the bulb has gone")
        polite = mqtt.Client("polite", will=("fridge/light", "should not be sent", False)).connect(self.broker.port)
        polite.disconnect()
        with self.assertRaises(queue.Empty):
            watcher.get(timeout=0.3)

    def test_same_client_id_takes_over_the_old_session(self):
        old = self.client("same")
        self.client("same")
        self.assertIsNone(old.get(timeout=2))           # the old connection was closed
        deadline = time.time() + 2
        while len(self.broker.sessions) != 1 and time.time() < deadline:
            time.sleep(0.01)
        self.assertEqual([s.client_id for s in self.broker.sessions], ["same"])

    def test_keepalive_drops_a_silent_client(self):
        watcher = self.client("watcher")
        watcher.subscribe("gone")
        self.client("sleepy", keepalive=1, will=("gone", "dozed off", False))
        self.assertEqual(watcher.get(timeout=4).payload, b"dozed off")


class Shutdown(unittest.TestCase):
    def test_close_ends_every_connection_and_frees_the_port(self):
        broker = mqtt.Broker().start()
        port = broker.port
        c = mqtt.Client("c").connect(port)
        broker.close()
        self.assertIsNone(c.get(timeout=2))
        with self.assertRaises(OSError):
            socket.create_connection(("127.0.0.1", port), timeout=1).close()
        with mqtt.Broker(port=port) as again:           # the port can be used again straight away
            self.assertEqual(again.port, port)
        c.drop()


if __name__ == "__main__":
    unittest.main()
