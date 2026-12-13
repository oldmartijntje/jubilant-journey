"""NBT, Minecraft's Named Binary Tag format (Java Edition), read and written with the standard library.

The format, as documented on the Minecraft wiki and in Notch's original NBT.txt: a file is one
named tag, almost always a Compound named "" (or "Data"), big-endian, and usually gzipped
(level.dat, playerdata/*.dat), sometimes zlib, sometimes raw.

    tag   := id:u8  name:String  payload        (id 0, End, has no name and no payload)
    1 Byte  i8    2 Short i16    3 Int i32    4 Long i64    5 Float f32    6 Double f64
    7 ByteArray  i32 length, then that many i8
    8 String     u16 length, then "modified UTF-8" (Java's: NUL is C0 80, astral characters as surrogate pairs)
    9 List       element id:u8, i32 length, then that many payloads (no names)
    10 Compound  named tags until an End
    11 IntArray  i32 length, then i32s      12 LongArray  i32 length, then i64s

Values come back as ordinary Python values that remember their tag: Byte(3) == 3 and is an int,
Compound is a dict, List is a list with .elem (the element tag id). write() turns them back into
the same bytes, so read(write(x)) == x.
"""
import gzip
import io
import struct
import zlib

MAX_DEPTH = 512                 # Minecraft's own limit
MAX_SIZE = 16 * 1024 * 1024     # decompressed; a level.dat is a few kilobytes


class NBTError(ValueError):
    """The bytes are not NBT, or not NBT we are willing to believe."""


class Byte(int): ID = 1
class Short(int): ID = 2
class Int(int): ID = 3
class Long(int): ID = 4
class Float(float): ID = 5
class Double(float): ID = 6
class ByteArray(bytes): ID = 7
class String(str): ID = 8


class List(list):
    ID = 9

    def __init__(self, elem=0, items=()):
        super().__init__(items)
        self.elem = elem

    def __eq__(self, other):
        return isinstance(other, List) and (self.elem == other.elem or not self) and list.__eq__(self, other)

    __hash__ = None


class Compound(dict): ID = 10
class IntArray(list): ID = 11
class LongArray(list): ID = 12


NUMBERS = {1: (Byte, ">b"), 2: (Short, ">h"), 3: (Int, ">i"), 4: (Long, ">q"), 5: (Float, ">f"), 6: (Double, ">d")}
ARRAYS = {7: (ByteArray, 1), 11: (IntArray, 4), 12: (LongArray, 8)}
NAMES = {0: "End", 1: "Byte", 2: "Short", 3: "Int", 4: "Long", 5: "Float", 6: "Double", 7: "ByteArray",
         8: "String", 9: "List", 10: "Compound", 11: "IntArray", 12: "LongArray"}


# ---------------------------------------------------------------- modified UTF-8

def decode_mutf8(raw):
    try:
        s = raw.replace(b"\xc0\x80", b"\x00").decode("utf-8", "surrogatepass")
        return s.encode("utf-16-le", "surrogatepass").decode("utf-16-le")  # rejoin surrogate pairs
    except UnicodeError as e:
        raise NBTError(f"a string that is not modified UTF-8: {e}") from None


def encode_mutf8(s):
    units = s.encode("utf-16-le", "surrogatepass")
    split = "".join(chr(int.from_bytes(units[i:i + 2], "little")) for i in range(0, len(units), 2))
    return split.encode("utf-8", "surrogatepass").replace(b"\x00", b"\xc0\x80")


# ---------------------------------------------------------------- reading

class _Reader:
    def __init__(self, data):
        self.data, self.pos = data, 0

    def take(self, n):
        if n < 0 or self.pos + n > len(self.data):
            raise NBTError(f"the file ends early (wanted {n} bytes at offset {self.pos}, {len(self.data) - self.pos} left)")
        chunk = self.data[self.pos:self.pos + n]
        self.pos += n
        return chunk

    def unpack(self, fmt):
        return struct.unpack(fmt, self.take(struct.calcsize(fmt)))[0]

    def length(self):
        n = self.unpack(">i")
        if n < 0:
            raise NBTError(f"a negative length ({n}) at offset {self.pos - 4}")
        return n

    def string(self):
        return String(decode_mutf8(self.take(self.unpack(">H"))))

    def payload(self, tid, depth):
        if depth > MAX_DEPTH:
            raise NBTError(f"nested more than {MAX_DEPTH} deep")
        if tid in NUMBERS:
            cls, fmt = NUMBERS[tid]
            return cls(self.unpack(fmt))
        if tid in ARRAYS:
            cls, size = ARRAYS[tid]
            n = self.length()
            raw = self.take(n * size)
            return cls(raw) if size == 1 else cls(struct.unpack(f">{n}{'iq'[size == 8]}", raw))
        if tid == 8:
            return self.string()
        if tid == 9:
            elem, n = self.unpack(">B"), self.length()
            if elem not in NAMES:
                raise NBTError(f"a list of unknown tag type {elem}")
            if elem == 0 and n:
                raise NBTError("a list of End tags that is not empty")
            if n > len(self.data) - self.pos:  # every element is at least a byte long (except End)
                raise NBTError(f"a list of {n} that cannot fit in what is left of the file")
            return List(elem, (self.payload(elem, depth + 1) for _ in range(n)))
        if tid == 10:
            out = Compound()
            while True:
                t = self.unpack(">B")
                if t == 0:
                    return out
                if t not in NAMES:
                    raise NBTError(f"unknown tag type {t} at offset {self.pos - 1}")
                name = self.string()
                out[name] = self.payload(t, depth + 1)
        raise NBTError(f"unknown tag type {tid}")


def decompress(blob):
    """gzip (1F 8B), zlib (78 ..), or raw NBT (starts with 0A, a Compound)."""
    try:
        if blob[:2] == b"\x1f\x8b":
            with gzip.GzipFile(fileobj=io.BytesIO(blob)) as g:
                data = g.read(MAX_SIZE + 1)
        elif blob[:1] == b"\x78":
            d = zlib.decompressobj()
            data = d.decompress(blob, MAX_SIZE + 1)
        else:
            return blob
    except (OSError, EOFError, zlib.error) as e:
        raise NBTError(f"the compression is broken: {e}") from None
    if len(data) > MAX_SIZE:
        raise NBTError(f"it unpacks to more than {MAX_SIZE // 1024 // 1024} MiB")
    return data


def read(blob):
    """Bytes of a .dat file -> (root name, root Compound)."""
    data = decompress(blob)
    r = _Reader(data)
    if not data:
        raise NBTError("an empty file")
    tid = r.unpack(">B")
    if tid != 10:
        raise NBTError(f"the root is a {NAMES.get(tid, f'tag {tid}')}, not a Compound")
    name = r.string()
    return name, r.payload(10, 0)


# ---------------------------------------------------------------- writing

def _write(out, value):
    tid = value.ID
    if tid in NUMBERS:
        out.append(struct.pack(NUMBERS[tid][1], value))
    elif tid in ARRAYS:
        size = ARRAYS[tid][1]
        out.append(struct.pack(">i", len(value)))
        out.append(bytes(value) if size == 1 else struct.pack(f">{len(value)}{'iq'[size == 8]}", *value))
    elif tid == 8:
        raw = encode_mutf8(value)
        out.append(struct.pack(">H", len(raw)) + raw)
    elif tid == 9:
        if any(getattr(v, "ID", None) != value.elem for v in value):
            raise NBTError("a list whose items are not all its element type")
        out.append(struct.pack(">Bi", value.elem, len(value)))
        for v in value:
            _write(out, v)
    elif tid == 10:
        for k, v in value.items():
            out.append(struct.pack(">B", v.ID))
            _write(out, String(k))
            _write(out, v)
        out.append(b"\x00")


def write(root, name="", compress="gzip"):
    """A Compound -> the bytes of a .dat file (gzip like level.dat, or 'zlib', or None for raw)."""
    out = [b"\x0a"]
    _write(out, String(name))
    _write(out, root)
    data = b"".join(out)
    if compress == "gzip":
        return gzip.compress(data, mtime=0)
    if compress == "zlib":
        return zlib.compress(data)
    return data
