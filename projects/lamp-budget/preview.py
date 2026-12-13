#!/usr/bin/env python3
"""preview.py: a photograph of the Moth Council's chamber, taken without Unity.

    python3 preview.py                    # writes chamber.png (640x400) from UnityProject/
    python3 preview.py --size 160x100 -o /tmp/small.png

Python 3 standard library only. It reads the scene the way Unity would (the same YAML, the same
.meta GUIDs, the same .obj, the same materials and lights), then draws it with a little software
rasteriser: a z-buffer, Gouraud shading from the scene's lamps, the moonlight and the ambient colour,
a soft glow round every lamp that has a bulb, and 2x2 supersampling. The PNG is written with zlib
and struct. The same scene always gives the same bytes.
"""
import math
import os
import struct
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import check  # noqa: E402
import unity_yaml as uy  # noqa: E402


# --- small vector and matrix helpers (3x4 affine matrices as 12-tuples, row-major) -----------------

def q2m(x, y, z, w):
    return (1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
            2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
            2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y))


def trs(p, q, s):
    r = q2m(*q)
    return (r[0] * s[0], r[1] * s[1], r[2] * s[2], p[0],
            r[3] * s[0], r[4] * s[1], r[5] * s[2], p[1],
            r[6] * s[0], r[7] * s[1], r[8] * s[2], p[2])


def mul(a, b):
    out = []
    for i in range(3):
        row = a[4 * i:4 * i + 4]
        for j in range(4):
            v = row[0] * b[j] + row[1] * b[4 + j] + row[2] * b[8 + j]
            out.append(v + (row[3] if j == 3 else 0))
    return tuple(out)


def apply(m, v):
    return (m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3],
            m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7],
            m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11])


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def norm(a):
    n = math.sqrt(dot(a, a)) or 1.0
    return (a[0] / n, a[1] / n, a[2] / n)


def vec(d, keys="xyz"):
    return tuple(float(d[k]) for k in keys)


def rgb(d):
    return (float(d["r"]), float(d["g"]), float(d["b"]))


# --- reading the scene ---------------------------------------------------------------------------

class Chamber:
    def __init__(self, root):
        self.pr = check.Project(root).load()
        scene = next(r for r in self.pr.yaml if r.endswith(".unity"))
        self.docs = {d.id: d for d in self.pr.yaml[scene]}
        self.world = {}
        self.verts = {}    # obj rel -> [vertices], x flipped as Unity's importer does
        self.faces = {}    # obj rel -> {name: faces}
        for rel, text in self.pr.obj_text.items():
            vs = []
            for line in text.split("\n"):
                if line.startswith("v "):
                    x, y, z = (float(t) for t in line.split()[1:4])
                    vs.append((-x, y, z))
            self.verts[rel] = vs
            self.faces[rel] = self.pr.objs[rel][1]

    def matrix(self, tr_id):
        if tr_id not in self.world:
            b = self.docs[tr_id].body
            local = trs(vec(b["m_LocalPosition"]), vec(b["m_LocalRotation"], "xyzw"), vec(b["m_LocalScale"]))
            father = int(b["m_Father"]["fileID"])
            self.world[tr_id] = mul(self.matrix(father), local) if father else local
        return self.world[tr_id]

    def components(self, go_id):
        go = self.docs[go_id].body
        return [self.docs[int(c["component"]["fileID"])] for c in go["m_Component"]]

    def active(self, go_id):
        """A GameObject is drawn only if it and all its parents are active."""
        while go_id:
            go = self.docs[go_id]
            if go.body.get("m_IsActive") != "1":
                return False
            tr = next(c for c in self.components(go_id) if c.cls == 4)
            father = int(tr.body["m_Father"]["fileID"])
            go_id = int(self.docs[father].body["m_GameObject"]["fileID"]) if father else 0
        return True

    def material(self, ref):
        rel = self.pr.by_guid[ref["guid"]]
        props = self.pr.yaml[rel][0].body["m_SavedProperties"]
        colours = {k: rgb(v) for c in props.get("m_Colors", []) for k, v in c.items()}
        return colours.get("_Color", (0.8, 0.8, 0.8)), colours.get("_EmissionColor", (0, 0, 0))

    def gather(self):
        meshes, lights, camera = [], [], None
        settings = next(d for d in self.docs.values() if d.kind == "RenderSettings").body
        ambient = rgb(settings["m_AmbientSkyColor"])
        for go_id, go in self.docs.items():
            if go.cls != 1 or not self.active(go_id):
                continue
            comps = self.components(go_id)
            tr = next(c for c in comps if c.cls == 4)
            m = self.matrix(tr.id)
            mf = next((c for c in comps if c.cls == 33), None)
            mr = next((c for c in comps if c.cls == 23), None)
            if mf and mr and mr.body.get("m_Enabled") == "1":
                ref = mf.body["m_Mesh"]
                rel = self.pr.by_guid[ref["guid"]]
                name = self.pr.mesh_names(rel)[int(ref["fileID"])]
                albedo, emission = self.material(mr.body["m_Materials"][0])
                meshes.append((go.body["m_Name"], rel, name, m, albedo, emission))
            for c in comps:
                if c.cls == 108 and c.body.get("m_Enabled") == "1" and float(c.body["m_Intensity"]) > 0:
                    col, inten = rgb(c.body["m_Color"]), float(c.body["m_Intensity"])
                    if c.body["m_Type"] == "1":
                        fwd = norm((m[2], m[6], m[10]))
                        lights.append(("sun", fwd, col, inten, 0))
                    else:
                        lights.append(("point", (m[3], m[7], m[11]), col, inten, float(c.body["m_Range"])))
                if c.cls == 20 and c.body.get("m_Enabled") == "1":
                    camera = (m, float(c.body["field of view"]), float(c.body["near clip plane"]),
                              rgb(c.body["m_BackGroundColor"]))
        return meshes, lights, camera, ambient


# --- drawing -------------------------------------------------------------------------------------

def shade(p, n, eye, albedo, emission, lights, ambient):
    if dot(n, sub(eye, p)) < 0:
        n = (-n[0], -n[1], -n[2])           # thin things (wings, shades, paper) are lit on both sides
    r, g, b = ambient
    for kind, where, col, inten, rng in lights:
        if kind == "sun":
            k = max(0.0, -dot(n, where)) * inten
        else:
            d = sub(where, p)
            dist = math.sqrt(dot(d, d)) or 1e-6
            if dist >= rng:
                continue
            t = dist / rng
            k = max(0.0, dot(n, d) / dist) * inten / (1 + 25 * t * t) * (1 - t * t)
        r, g, b = r + col[0] * k, g + col[1] * k, b + col[2] * k
    return (albedo[0] * r + emission[0], albedo[1] * g + emission[1], albedo[2] * b + emission[2])


def render(root, width, height, ss=2):
    ch = Chamber(root)
    meshes, lights, camera, ambient = ch.gather()
    cam, fov, near, background = camera
    W, H = width * ss, height * ss
    eye = (cam[3], cam[7], cam[11])
    # camera axes (columns of its rotation): right, up, forward
    axes = [norm((cam[0], cam[4], cam[8])), norm((cam[1], cam[5], cam[9])), norm((cam[2], cam[6], cam[10]))]
    f = (H / 2) / math.tan(math.radians(fov) / 2)
    zbuf = [float("inf")] * (W * H)
    img = [background] * (W * H)

    def project(p):
        d = sub(p, eye)
        x, y, z = dot(d, axes[0]), dot(d, axes[1]), dot(d, axes[2])
        if z < near:
            return None
        return (W / 2 + f * x / z, H / 2 - f * y / z, z)

    for name, rel, mesh, m, albedo, emission in meshes:
        vs = ch.verts[rel]
        for face in ch.faces[rel][mesh]:
            world = [apply(m, vs[i - 1]) for i in face]
            n = norm(cross(sub(world[1], world[0]), sub(world[2], world[0])))
            lit = [shade(p, n, eye, albedo, emission, lights, ambient) for p in world]
            scr = [project(p) for p in world]
            if any(s is None for s in scr):
                continue
            for k in range(1, len(face) - 1):      # a fan of triangles
                tri(img, zbuf, W, H, (scr[0], scr[k], scr[k + 1]), (lit[0], lit[k], lit[k + 1]))

    # a soft glow round every lamp with a bulb
    for kind, where, col, inten, rng in lights:
        if kind != "point":
            continue
        s = project(where)
        if s is None:
            continue
        R = 0.09 * f / s[2]
        x0, x1 = max(0, int(s[0] - 3 * R)), min(W, int(s[0] + 3 * R) + 1)
        y0, y1 = max(0, int(s[1] - 3 * R)), min(H, int(s[1] + 3 * R) + 1)
        for y in range(y0, y1):
            for x in range(x0, x1):
                d2 = ((x - s[0]) ** 2 + (y - s[1]) ** 2) / (R * R)
                k = 0.35 * inten * math.exp(-d2)
                if k > 0.002:
                    c = img[y * W + x]
                    img[y * W + x] = (c[0] + col[0] * k, c[1] + col[1] * k, c[2] + col[2] * k)

    # downsample, tone map, gamma
    out = bytearray()
    lut = [0] * 4097
    for i in range(4097):
        v = i / 1024.0                       # 0..4 linear
        v = v / (1 + v * 0.35)               # a gentle shoulder, so the shades do not clip flat
        lut[i] = max(0, min(255, round(255 * min(1.0, v) ** (1 / 2.2))))
    for y in range(height):
        out.append(0)
        for x in range(width):
            r = g = b = 0.0
            for dy in range(ss):
                row = (y * ss + dy) * W + x * ss
                for dx in range(ss):
                    c = img[row + dx]
                    r, g, b = r + c[0], g + c[1], b + c[2]
            n = ss * ss
            out += bytes((lut[min(4096, int(r / n * 1024))], lut[min(4096, int(g / n * 1024))],
                          lut[min(4096, int(b / n * 1024))]))
    return png(width, height, bytes(out))


def tri(img, zbuf, W, H, s, c):
    (x0, y0, z0), (x1, y1, z1), (x2, y2, z2) = s
    area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    if abs(area) < 1e-9:
        return
    minx, maxx = max(0, int(min(x0, x1, x2))), min(W - 1, int(max(x0, x1, x2)) + 1)
    miny, maxy = max(0, int(min(y0, y1, y2))), min(H - 1, int(max(y0, y1, y2)) + 1)
    iz0, iz1, iz2 = 1 / z0, 1 / z1, 1 / z2
    inv = 1 / area
    for y in range(miny, maxy + 1):
        py = y + 0.5
        for x in range(minx, maxx + 1):
            px = x + 0.5
            w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * inv
            w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * inv
            w2 = 1 - w0 - w1
            if w0 < 0 or w1 < 0 or w2 < 0:
                continue
            iz = w0 * iz0 + w1 * iz1 + w2 * iz2
            z = 1 / iz
            i = y * W + x
            if z >= zbuf[i]:
                continue
            zbuf[i] = z
            a, b, d = w0 * iz0 * z, w1 * iz1 * z, w2 * iz2 * z   # perspective-correct colour
            img[i] = (a * c[0][0] + b * c[1][0] + d * c[2][0],
                      a * c[0][1] + b * c[1][1] + d * c[2][1],
                      a * c[0][2] + b * c[1][2] + d * c[2][2])


def png(width, height, raw):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
            + chunk(b"tEXt", b"Title\x00The Moth Council's budget meeting about lamps (Gallery CCVI)")
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def main(argv):
    size, out, root = "640x400", os.path.join(HERE, "chamber.png"), os.path.join(HERE, "UnityProject")
    it = iter(argv)
    for a in it:
        if a == "--size":
            size = next(it)
        elif a in ("-o", "--out"):
            out = next(it)
        else:
            root = a
    w, h = (int(t) for t in size.lower().split("x"))
    data = render(root, w, h)
    with open(out, "wb") as fh:
        fh.write(data)
    print(f"Photographed the chamber: {out} ({w}x{h}, {len(data)} bytes).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
