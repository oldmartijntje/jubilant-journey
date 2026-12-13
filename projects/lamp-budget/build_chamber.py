#!/usr/bin/env python3
"""build_chamber.py: writes the Moth Council's chamber as a small Unity project, by hand.

    python3 build_chamber.py          # (re)writes UnityProject/ (the model, the scene, the materials, the metas)
    python3 build_chamber.py --check  # exits 1 if UnityProject/ is not what this script would write

Python 3 standard library only. Unity is not installed here and never needs to be: the scene is
written in Unity's own YAML, the model is a Wavefront .obj, and every GUID is worked out from the
asset's path, so building twice gives the same bytes. The C# script and the minutes are written by
hand (Dusty, with a flask of chai) and are only given their .meta files here.
"""
import hashlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.join(HERE, "UnityProject")
EDITOR_VERSION = "2022.3.20f1"
HEADER = "%YAML 1.1\n%TAG !u! tag:unity3d.com,2011:\n"
BUILTIN_EXTRA = "0000000000000000f000000000000000"  # Unity's built-in extra resources (the Standard shader)

# ---------------------------------------------------------------------------------------------
# The budget. In glimmers, the council's currency (one glimmer: the light of one lamp for one night).
# ---------------------------------------------------------------------------------------------
TOTAL_BUDGET = 100
LINE_ITEMS = (
    ("Lamp oil, four lamps, one winter", 48),
    ("Wicks (trimmed; Wick says this is not a conflict of interest)", 12),
    ("Bonks (shades straightened, foreheads iced)", 15),
    ("Dusting, chai included", 9),
    ("Gavel upkeep", 6),
    ("One more lamp (the motion)", 10),
    ("A bulb for the one more lamp", 0),
)

# ---------------------------------------------------------------------------------------------
# Geometry. Metres, y up. Each mesh is a list of vertices and a list of faces (0-based here).
# ---------------------------------------------------------------------------------------------


class Mesh:
    def __init__(self, name):
        self.name, self.v, self.f = name, [], []

    def add(self, verts, faces):
        base = len(self.v)
        self.v.extend(verts)
        self.f.extend(tuple(base + i for i in face) for face in faces)
        return self


def cylinder(r0, r1, h, y0=0.0, segs=24, caps=True):
    """A frustum standing on y0: radius r0 at the bottom, r1 at the top."""
    v, f = [], []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        v.append((r0 * math.cos(a), y0, r0 * math.sin(a)))
        v.append((r1 * math.cos(a), y0 + h, r1 * math.sin(a)))
    for i in range(segs):
        j = (i + 1) % segs
        f.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    if caps:
        bottom, top = len(v), len(v) + 1
        v += [(0.0, y0, 0.0), (0.0, y0 + h, 0.0)]
        for i in range(segs):
            j = (i + 1) % segs
            f.append((bottom, 2 * j, 2 * i))
            f.append((top, 2 * i + 1, 2 * j + 1))
    return v, f


def disc(r, y, segs=48, rings=8, down=False):
    """A flat round disc facing up (or down), cut into rings so that light can pool on it."""
    v, f = [(0.0, y, 0.0)], []
    for k in range(1, rings + 1):
        rr = r * k / rings
        v += [(rr * math.cos(2 * math.pi * i / segs), y, rr * math.sin(2 * math.pi * i / segs)) for i in range(segs)]
    ring = lambda k, i: 1 + (k - 1) * segs + i % segs
    for i in range(segs):
        f.append((0, ring(1, i + 1), ring(1, i)))
    for k in range(1, rings):
        for i in range(segs):
            f.append((ring(k, i), ring(k, i + 1), ring(k + 1, i + 1), ring(k + 1, i)))
    if down:
        f = [tuple(reversed(face)) for face in f]
    return v, f


def box(cx, cy, cz, sx, sy, sz):
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    v = [(cx + x, cy + y, cz + z) for x in (-hx, hx) for y in (-hy, hy) for z in (-hz, hz)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return v, f


def lying_along_x(verts, at):
    """Turns a y-up cylinder onto its side, along x, centred at `at`."""
    return [(y + at[0], x + at[1], z + at[2]) for x, y, z in verts]


def meshes():
    floor = Mesh("Floor").add(*disc(6.0, 0.0, segs=48, rings=20))
    table = Mesh("Table")
    table.add(*cylinder(1.2, 1.2, 0.06, 0.72, segs=48, caps=False))
    table.add(*disc(1.2, 0.78, segs=48, rings=8))
    table.add(*disc(1.2, 0.72, segs=48, rings=1, down=True))
    table.add(*cylinder(0.12, 0.12, 0.72, 0.0, segs=16, caps=False))
    table.add(*cylinder(0.5, 0.45, 0.04, 0.0, segs=32))
    lamp = Mesh("Lamp")
    lamp.add(*cylinder(0.09, 0.08, 0.03, 0.0, segs=20))
    lamp.add(*cylinder(0.012, 0.012, 0.3, 0.03, segs=8, caps=False))
    shade = Mesh("LampShade").add(*cylinder(0.13, 0.07, 0.14, 0.25, segs=24, caps=False))
    gavel = Mesh("Gavel")
    gavel.add(*box(0.0, 0.0, 0.14, 0.022, 0.022, 0.28))
    hv, hf = cylinder(0.045, 0.045, 0.16, -0.08, segs=16)
    gavel.add(lying_along_x(hv, (0.0, 0.0, 0.3)), hf)
    block = Mesh("SoundBlock").add(*cylinder(0.075, 0.07, 0.03, 0.0, segs=20))
    agenda = Mesh("Agenda").add(*box(0.0, 0.002, 0.0, 0.3, 0.004, 0.42))
    ink = Mesh("AgendaInk")
    ink.add(*box(0.0, 0.0, 0.16, 0.2, 0.002, 0.024))   # the heading
    for k in range(7):                                    # seven line items, one of them zero
        ink.add(*box(-0.02, 0.0, 0.1 - k * 0.04, 0.16 if k != 6 else 0.07, 0.002, 0.01))
        ink.add(*box(0.11, 0.0, 0.1 - k * 0.04, 0.03, 0.002, 0.01))
    stool = Mesh("Stool")
    stool.add(*cylinder(0.22, 0.22, 0.05, 0.45, segs=24))
    stool.add(*cylinder(0.04, 0.04, 0.45, 0.0, segs=8, caps=False))
    moth = Mesh("Moth")
    moth.add(*box(0.0, 0.0, 0.0, 0.022, 0.02, 0.07))     # the body
    for side in (-1, 1):                                  # two wings a side, raised a little
        moth.add([(0.0, 0.0, 0.03), (side * 0.085, 0.025, 0.012), (side * 0.07, 0.02, -0.02)], [(0, 1, 2)])
        moth.add([(0.0, 0.0, -0.005), (side * 0.06, 0.018, -0.025), (side * 0.03, 0.01, -0.05)], [(0, 1, 2)])
    return [floor, table, lamp, shade, gavel, block, agenda, ink, stool, moth]


def obj_text(ms):
    out = ["# The Moth Council's budget chamber. Gallery CCVI, by Dusty.",
           "# Written by build_chamber.py (Python standard library). Metres, y up.",
           "# Unity imports one mesh per object below (and flips x, as it does with every .obj)."]
    base = 1
    for m in ms:
        out.append("o " + m.name)
        out += ["v %.4f %.4f %.4f" % p for p in m.v]
        out += ["f " + " ".join(str(base + i) for i in face) for face in m.f]
        base += len(m.v)
    return "\n".join(out) + "\n"


# ---------------------------------------------------------------------------------------------
# Identities. A GUID is the md5 of the asset's path; a fileID is a number worked out from a name.
# ---------------------------------------------------------------------------------------------

def guid(rel):
    return hashlib.md5(("lamp-budget/" + rel).encode()).hexdigest()


def fid(*parts):
    return int(hashlib.md5("/".join(parts).encode()).hexdigest()[:15], 16)


MESH_IDS = {}  # mesh name -> fileID inside the .obj (Unity's 43xxxxx family, as older projects keep)


def mesh_ids(ms):
    for i, m in enumerate(ms):
        MESH_IDS[m.name] = 4300000 + 2 * i


# ---------------------------------------------------------------------------------------------
# Materials (.mat). Name, colour, emission.
# ---------------------------------------------------------------------------------------------
MATERIALS = {
    "Carpet": ((0.42, 0.11, 0.13), (0, 0, 0), 0.1),
    "Oak": ((0.48, 0.31, 0.17), (0, 0, 0), 0.35),
    "Brass": ((0.78, 0.6, 0.27), (0, 0, 0), 0.7),
    "ShadeLit": ((1.0, 0.87, 0.6), (1.0, 0.7, 0.35), 0.2),
    "ShadeUnlit": ((0.62, 0.6, 0.55), (0, 0, 0), 0.2),
    "Paper": ((0.93, 0.9, 0.8), (0, 0, 0), 0.1),
    "Ink": ((0.12, 0.12, 0.2), (0, 0, 0), 0.1),
    "MothWing": ((0.72, 0.66, 0.55), (0, 0, 0), 0.05),
}


def fmt(x):
    s = ("%.4f" % x).rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def colour(c, a=1):
    return "{r: %s, g: %s, b: %s, a: %s}" % (fmt(c[0]), fmt(c[1]), fmt(c[2]), fmt(a))


def material_text(name):
    albedo, emission, gloss = MATERIALS[name]
    keywords = "_EMISSION" if any(emission) else ""
    return HEADER + f"""--- !u!21 &2100000
Material:
  serializedVersion: 8
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {{fileID: 0}}
  m_PrefabInstance: {{fileID: 0}}
  m_PrefabAsset: {{fileID: 0}}
  m_Name: {name}
  m_Shader: {{fileID: 46, guid: {BUILTIN_EXTRA}, type: 0}}
  m_Parent: {{fileID: 0}}
  m_ModifiedSerializedProperties: 0
  m_ValidKeywords: [{keywords}]
  m_InvalidKeywords: []
  m_LightmapFlags: 4
  m_EnableInstancingVariants: 0
  m_DoubleSidedGI: 0
  m_CustomRenderQueue: -1
  stringTagMap: {{}}
  disabledShaderPasses: []
  m_LockedProperties:
  m_SavedProperties:
    serializedVersion: 3
    m_TexEnvs: []
    m_Ints: []
    m_Floats:
    - _Glossiness: {fmt(gloss)}
    - _Metallic: {"0.8" if name == "Brass" else "0"}
    m_Colors:
    - _Color: {colour(albedo)}
    - _EmissionColor: {colour(emission)}
  m_BuildTextureStacks: []
"""


# ---------------------------------------------------------------------------------------------
# The scene.
# ---------------------------------------------------------------------------------------------

def euler_to_quat(x, y, z):
    """Unity's order: z, then x, then y (degrees)."""
    hx, hy, hz = (math.radians(a) / 2 for a in (x, y, z))
    cx, sx, cy, sy, cz, sz = math.cos(hx), math.sin(hx), math.cos(hy), math.sin(hy), math.cos(hz), math.sin(hz)
    return (cy * sx * cz + sy * cx * sz, sy * cx * cz - cy * sx * sz,
            cy * cx * sz - sy * sx * cz, cy * cx * cz + sy * sx * sz)


class Scene:
    def __init__(self):
        self.docs = []        # (classID, fileID, text)
        self.roots = []

    def doc(self, cls, ident, body):
        self.docs.append((cls, ident, body))

    def obj(self, name, parent=None, pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1),
            mesh=None, material=None, light=None, active=True):
        path = (parent["path"] + "/" if parent else "") + name
        go, tr = fid(path, "GameObject"), fid(path, "Transform")
        comps = [tr]
        node = {"name": name, "path": path, "go": go, "tr": tr, "children": [], "parent": parent,
                "pos": pos, "rot": rot, "scale": scale, "comps": comps, "active": active}
        if mesh:
            mf, mr = fid(path, "MeshFilter"), fid(path, "MeshRenderer")
            comps += [mf, mr]
            node["mesh"], node["material"] = (mf, mr, mesh), material
        if light:
            node["light"] = fid(path, "Light")
            comps.append(node["light"])
            node["light_args"] = light
        node["extra"] = []
        if parent:
            parent["children"].append(node)
        else:
            self.roots.append(node)
        return node

    def add_component(self, node, cls, ident, body):
        node["comps"].append(ident)
        node["extra"].append((cls, ident, body))

    def emit(self, node):
        q = euler_to_quat(*node["rot"])
        children = "".join(f"\n  - {{fileID: {c['tr']}}}" for c in node["children"])
        father = node["parent"]["tr"] if node["parent"] else 0
        comps = "".join(f"\n  - component: {{fileID: {c}}}" for c in node["comps"])
        self.doc(1, node["go"], f"""GameObject:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {{fileID: 0}}
  m_PrefabInstance: {{fileID: 0}}
  m_PrefabAsset: {{fileID: 0}}
  serializedVersion: 6
  m_Component:{comps}
  m_Layer: 0
  m_Name: {node['name']}
  m_TagString: {'MainCamera' if node['name'] == 'Main Camera' else 'Untagged'}
  m_Icon: {{fileID: 0}}
  m_NavMeshLayer: 0
  m_StaticEditorFlags: 0
  m_IsActive: {1 if node['active'] else 0}""")
        p, s, e = node["pos"], node["scale"], node["rot"]
        self.doc(4, node["tr"], f"""Transform:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {{fileID: 0}}
  m_PrefabInstance: {{fileID: 0}}
  m_PrefabAsset: {{fileID: 0}}
  m_GameObject: {{fileID: {node['go']}}}
  serializedVersion: 2
  m_LocalRotation: {{x: {fmt(q[0])}, y: {fmt(q[1])}, z: {fmt(q[2])}, w: {fmt(q[3])}}}
  m_LocalPosition: {{x: {fmt(p[0])}, y: {fmt(p[1])}, z: {fmt(p[2])}}}
  m_LocalScale: {{x: {fmt(s[0])}, y: {fmt(s[1])}, z: {fmt(s[2])}}}
  m_ConstrainProportionsScale: 0
  m_Children:{children if children else ' []'}
  m_Father: {{fileID: {father}}}
  m_LocalEulerAnglesHint: {{x: {fmt(e[0])}, y: {fmt(e[1])}, z: {fmt(e[2])}}}""")
        if "mesh" in node:
            mf, mr, mesh = node["mesh"]
            self.doc(33, mf, f"""MeshFilter:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {{fileID: 0}}
  m_PrefabInstance: {{fileID: 0}}
  m_PrefabAsset: {{fileID: 0}}
  m_GameObject: {{fileID: {node['go']}}}
  m_Mesh: {{fileID: {MESH_IDS[mesh]}, guid: {guid('Assets/Models/CouncilChamber.obj')}, type: 3}}""")
            self.doc(23, mr, f"""MeshRenderer:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {{fileID: 0}}
  m_PrefabInstance: {{fileID: 0}}
  m_PrefabAsset: {{fileID: 0}}
  m_GameObject: {{fileID: {node['go']}}}
  m_Enabled: 1
  m_CastShadows: 1
  m_ReceiveShadows: 1
  m_DynamicOccludee: 1
  m_StaticShadowCaster: 0
  m_MotionVectors: 1
  m_LightProbeUsage: 1
  m_ReflectionProbeUsage: 1
  m_RayTracingMode: 2
  m_RayTraceProcedural: 0
  m_RenderingLayerMask: 1
  m_RendererPriority: 0
  m_Materials:
  - {{fileID: 2100000, guid: {guid('Assets/Materials/' + node['material'] + '.mat')}, type: 2}}
  m_StaticBatchInfo:
    firstSubMesh: 0
    subMeshCount: 0
  m_StaticBatchRoot: {{fileID: 0}}
  m_ProbeAnchor: {{fileID: 0}}
  m_LightProbeVolumeOverride: {{fileID: 0}}
  m_ScaleInLightmap: 1
  m_ReceiveGI: 1
  m_PreserveUVs: 0
  m_IgnoreNormalsForChartDetection: 0
  m_ImportantGI: 0
  m_StitchLightmapSeams: 1
  m_SelectedEditorRenderState: 3
  m_MinimumChartSize: 4
  m_AutoUVMaxDistance: 0.5
  m_AutoUVMaxAngle: 89
  m_LightmapParameters: {{fileID: 0}}
  m_SortingLayerID: 0
  m_SortingLayer: 0
  m_SortingOrder: 0
  m_AdditionalVertexStreams: {{fileID: 0}}""")
        if "light" in node:
            kind, col, intensity, rng, enabled = node["light_args"]
            self.doc(108, node["light"], f"""Light:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {{fileID: 0}}
  m_PrefabInstance: {{fileID: 0}}
  m_PrefabAsset: {{fileID: 0}}
  m_GameObject: {{fileID: {node['go']}}}
  m_Enabled: {1 if enabled else 0}
  serializedVersion: 10
  m_Type: {kind}
  m_Shape: 0
  m_Color: {colour(col)}
  m_Intensity: {fmt(intensity)}
  m_Range: {fmt(rng)}
  m_SpotAngle: 30
  m_InnerSpotAngle: 21.80208
  m_CookieSize: 10
  m_Shadows:
    m_Type: {2 if kind == 1 else 1}
    m_Resolution: -1
    m_CustomResolution: -1
    m_Strength: 1
    m_Bias: 0.05
    m_NormalBias: 0.4
    m_NearPlane: 0.2
  m_Cookie: {{fileID: 0}}
  m_DrawHalo: 0
  m_Flare: {{fileID: 0}}
  m_RenderMode: 0
  m_CullingMask:
    serializedVersion: 2
    m_Bits: 4294967295
  m_RenderingLayerMask: 1
  m_Lightmapping: 4
  m_LightShadowCasterMode: 0
  m_AreaSize: {{x: 1, y: 1}}
  m_BounceIntensity: 1
  m_ColorTemperature: 6570
  m_UseColorTemperature: 0
  m_BoundingSphereOverride: {{x: 0, y: 0, z: 0, w: 0}}
  m_UseBoundingSphereOverride: 0
  m_UseViewFrustumForShadowCasterCull: 1
  m_ShadowRadius: 0
  m_ShadowAngle: 0""")
        for cls, ident, body in node["extra"]:
            self.doc(cls, ident, body)
        for c in node["children"]:
            self.emit(c)

    def text(self):
        for r in self.roots:
            self.emit(r)
        out = [HEADER.rstrip("\n")]
        for cls, ident, body in self.docs:
            out.append(f"--- !u!{cls} &{ident}\n{body}")
        roots = "".join(f"\n  - {{fileID: {r['tr']}}}" for r in self.roots)
        out.append(f"--- !u!1660057539 &9223372036854775807\nSceneRoots:\n  m_ObjectHideFlags: 0\n  m_Roots:{roots}")
        return "\n".join(out) + "\n"


SETTINGS = HEADER + """--- !u!29 &1
OcclusionCullingSettings:
  m_ObjectHideFlags: 0
  serializedVersion: 2
  m_OcclusionBakeSettings:
    smallestOccluder: 5
    smallestHole: 0.25
    backfaceThreshold: 100
  m_SceneGUID: 00000000000000000000000000000000
  m_OcclusionCullingData: {fileID: 0}
--- !u!104 &2
RenderSettings:
  m_ObjectHideFlags: 0
  serializedVersion: 9
  m_Fog: 0
  m_FogColor: {r: 0.5, g: 0.5, b: 0.5, a: 1}
  m_FogMode: 3
  m_FogDensity: 0.01
  m_LinearFogStart: 0
  m_LinearFogEnd: 300
  m_AmbientSkyColor: {r: 0.11, g: 0.1, b: 0.16, a: 1}
  m_AmbientEquatorColor: {r: 0.11, g: 0.1, b: 0.16, a: 1}
  m_AmbientGroundColor: {r: 0.05, g: 0.04, b: 0.06, a: 1}
  m_AmbientIntensity: 1
  m_AmbientMode: 3
  m_SubtractiveShadowColor: {r: 0.42, g: 0.478, b: 0.627, a: 1}
  m_SkyboxMaterial: {fileID: 0}
  m_HaloStrength: 0.5
  m_FlareStrength: 1
  m_FlareFadeSpeed: 3
  m_HaloTexture: {fileID: 0}
  m_SpotCookie: {fileID: 0}
  m_DefaultReflectionMode: 0
  m_DefaultReflectionResolution: 128
  m_ReflectionBounces: 1
  m_ReflectionIntensity: 1
  m_CustomReflection: {fileID: 0}
  m_Sun: {fileID: SUN}
  m_UseRadianceAmbientProbe: 0
--- !u!157 &3
LightmapSettings:
  m_ObjectHideFlags: 0
  serializedVersion: 12
  m_GIWorkflowMode: 1
  m_GISettings:
    serializedVersion: 2
    m_BounceScale: 1
    m_IndirectOutputScale: 1
    m_AlbedoBoost: 1
    m_EnvironmentLightingMode: 0
    m_EnableBakedLightmaps: 0
    m_EnableRealtimeLightmaps: 0
  m_LightmapEditorSettings:
    serializedVersion: 12
    m_Resolution: 2
    m_BakeResolution: 40
    m_AtlasSize: 1024
    m_AO: 0
    m_Padding: 2
    m_LightmapParameters: {fileID: 0}
    m_LightmapsBakeMode: 1
    m_TextureCompression: 1
    m_MixedBakeMode: 2
  m_LightingDataAsset: {fileID: 0}
  m_LightingSettings: {fileID: 0}
--- !u!196 &4
NavMeshSettings:
  serializedVersion: 2
  m_ObjectHideFlags: 0
  m_BuildSettings:
    serializedVersion: 3
    agentTypeID: 0
    agentRadius: 0.5
    agentHeight: 2
    agentSlope: 45
    agentClimb: 0.4
    ledgeDropHeight: 0
    maxJumpAcrossDistance: 0
    minRegionArea: 2
    manualCellSize: 0
    cellSize: 0.16666667
    manualTileSize: 0
    tileSize: 256
    buildHeightMesh: 0
    maxJobWorkers: 0
    preserveTilesOutsideBounds: 0
  m_NavMeshData: {fileID: 0}
"""

LAMP_ANGLES = (210, 270, 330, 30, 120)   # degrees round the table; Lamp_5 is the new one, at the back
COUNCILLORS = (("Dusty", 0), ("Flutter", 1), ("Sir Bartholomew Wigglesworth III", 2), ("Councillor Lumen", 3))
STOOLS = (("Stool (Dusty)", 225), ("Stool (Flutter)", 285), ("Stool (Sir Bartholomew)", 0),
          ("Stool (Councillor Lumen)", 60), ("Stool (Baron Gerald, observing)", 150))


def on_table(angle, r):
    a = math.radians(angle)
    return (r * math.cos(a), 0.78, r * math.sin(a))


def scene_text():
    s = Scene()
    council = s.obj("Moth Council")
    s.obj("Floor", council, mesh="Floor", material="Carpet")
    s.obj("Round Table", council, mesh="Table", material="Oak")
    lamps_node = s.obj("Lamps", council)
    lights, lamp_pos = [], []
    for k, ang in enumerate(LAMP_ANGLES, 1):
        funded = k <= 4
        pos = on_table(ang, 0.92)
        lamp_pos.append(pos)
        lamp = s.obj(f"Lamp_{k}", lamps_node, pos=pos, rot=(0, -ang, 0), mesh="Lamp", material="Brass")
        s.obj("Shade", lamp, mesh="LampShade", material="ShadeLit" if funded else "ShadeUnlit")
        bulb = s.obj("Bulb" if funded else "Bulb (awaiting funding)", lamp, pos=(0, 0.3, 0),
                     light=(2, (1.0, 0.76, 0.45), 1.6 if funded else 0, 2.4, funded))
        lights.append(bulb["light"])
    gavel = s.obj("Gavel", council, pos=(0.5, 0.84, -0.32), rot=(-10, 235, 0), mesh="Gavel", material="Oak")
    s.obj("Sound Block", council, pos=(0.3, 0.78, -0.12), mesh="SoundBlock", material="Brass")
    agenda = s.obj("Agenda", council, pos=(-0.36, 0.78, -0.42), rot=(0, 14, 0), mesh="Agenda", material="Paper")
    s.obj("Agenda Ink", agenda, pos=(0, 0.0045, 0), mesh="AgendaInk", material="Ink")
    stools = s.obj("Stools", council)
    for name, ang in STOOLS:
        a = math.radians(ang)
        s.obj(name, stools, pos=(1.62 * math.cos(a), 0, 1.62 * math.sin(a)), mesh="Stool", material="Oak")
    moths = s.obj("Councillors", council)
    movers = []
    for k, (name, lamp) in enumerate(COUNCILLORS):
        x, y, z = lamp_pos[lamp]
        a = math.radians(LAMP_ANGLES[lamp] + 40)
        m = s.obj(name, moths, pos=(x + 0.2 * math.cos(a), y + 0.36 + 0.04 * k, z + 0.2 * math.sin(a)),
                  rot=(-20, 90 + 37 * k, 8), scale=(1.8, 1.8, 1.8), mesh="Moth", material="MothWing")
        movers.append(m["tr"])
    items = "".join(f"\n  - item: {name}\n    glimmers: {g}" for name, g in LINE_ITEMS)
    s.add_component(council, 114, fid("Moth Council", "CouncilChamber"), f"""MonoBehaviour:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {{fileID: 0}}
  m_PrefabInstance: {{fileID: 0}}
  m_PrefabAsset: {{fileID: 0}}
  m_GameObject: {{fileID: {council['go']}}}
  m_Enabled: 1
  m_EditorHideFlags: 0
  m_Script: {{fileID: 11500000, guid: {guid('Assets/Scripts/CouncilChamber.cs')}, type: 3}}
  m_Name:
  m_EditorClassIdentifier:
  totalBudget: {TOTAL_BUDGET}
  lineItems:{items}
  minutes: {{fileID: 4900000, guid: {guid('Assets/Council/Minutes.md')}, type: 3}}
  gavel: {{fileID: {gavel['tr']}}}
  bonkInterval: 4
  lamps:{''.join(f'{chr(10)}  - {{fileID: {l}}}' for l in lights)}
  councillors:{''.join(f'{chr(10)}  - {{fileID: {t}}}' for t in movers)}
  flutterRadius: 0.2""")
    s.obj("Main Camera", None, pos=(0, 2.9, -3.75), rot=(37, 0, 0))
    cam = s.roots[-1]
    s.add_component(cam, 20, fid("Main Camera", "Camera"), f"""Camera:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {{fileID: 0}}
  m_PrefabInstance: {{fileID: 0}}
  m_PrefabAsset: {{fileID: 0}}
  m_GameObject: {{fileID: {cam['go']}}}
  m_Enabled: 1
  serializedVersion: 2
  m_ClearFlags: 2
  m_BackGroundColor: {{r: 0.06, g: 0.05, b: 0.09, a: 1}}
  m_projectionMatrixMode: 1
  m_GateFitMode: 2
  m_FOVAxisMode: 0
  m_SensorSize: {{x: 36, y: 24}}
  m_LensShift: {{x: 0, y: 0}}
  m_FocalLength: 50
  m_NormalizedViewPortRect:
    serializedVersion: 2
    x: 0
    y: 0
    width: 1
    height: 1
  near clip plane: 0.1
  far clip plane: 100
  field of view: 40
  orthographic: 0
  orthographic size: 5
  m_Depth: -1
  m_CullingMask:
    serializedVersion: 2
    m_Bits: 4294967295
  m_RenderingPath: -1
  m_TargetTexture: {{fileID: 0}}
  m_TargetDisplay: 0
  m_TargetEye: 3
  m_HDR: 1
  m_AllowMSAA: 1
  m_AllowDynamicResolution: 0
  m_ForceIntoRT: 0
  m_OcclusionCulling: 1
  m_StereoConvergence: 10
  m_StereoSeparation: 0.022""")
    s.add_component(cam, 81, fid("Main Camera", "AudioListener"), f"""AudioListener:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {{fileID: 0}}
  m_PrefabInstance: {{fileID: 0}}
  m_PrefabAsset: {{fileID: 0}}
  m_GameObject: {{fileID: {cam['go']}}}
  m_Enabled: 1""")
    moon = s.obj("Moonlight (through the high window)", None, pos=(0, 4, 0), rot=(52, -35, 0),
                 light=(1, (0.62, 0.68, 1.0), 0.45, 10, True))
    text = s.text()
    return SETTINGS.replace("SUN", str(moon["light"])) + text[len(HEADER):]


# ---------------------------------------------------------------------------------------------
# Metas, settings, and the writing-out.
# ---------------------------------------------------------------------------------------------

def meta(rel, importer):
    return f"fileFormatVersion: 2\nguid: {guid(rel)}\n{importer}"


TAIL = "  userData: \n  assetBundleName: \n  assetBundleVariant: \n"
FOLDER = "folderAsset: yes\nDefaultImporter:\n  externalObjects: {}\n" + TAIL
DEFAULT = "DefaultImporter:\n  externalObjects: {}\n" + TAIL
NATIVE = "NativeFormatImporter:\n  externalObjects: {}\n  mainObjectFileID: 2100000\n" + TAIL
TEXT = "TextScriptImporter:\n  externalObjects: {}\n" + TAIL
MONO = ("MonoImporter:\n  externalObjects: {}\n  serializedVersion: 2\n  defaultReferences: []\n"
        "  executionOrder: 0\n  icon: {instanceID: 0}\n" + TAIL)


def model_meta(ms):
    table = "".join(f"  - first:\n      43: {MESH_IDS[m.name]}\n    second: {m.name}\n" for m in ms)
    return ("ModelImporter:\n  serializedVersion: 22200\n  internalIDToNameTable:\n" + table +
            "  externalObjects: {}\n  materials:\n    materialImportMode: 0\n    materialName: 0\n"
            "    materialSearch: 1\n    materialLocation: 1\n  animations:\n    animationType: 0\n"
            "    importAnimation: 0\n  meshes:\n    globalScale: 1\n    useFileScale: 1\n    meshCompression: 0\n"
            "    isReadable: 0\n    optimizeMeshPolygons: 1\n    optimizeMeshVertices: 1\n    weldVertices: 1\n"
            "  tangentSpace:\n    normalSmoothAngle: 30\n    normalImportMode: 0\n    tangentImportMode: 3\n"
            "  importAnimation: 0\n  importVisibility: 0\n  importCameras: 0\n  importLights: 0\n" + TAIL)


def files():
    """Every generated file: relative path -> text."""
    ms = meshes()
    mesh_ids(ms)
    out = {
        "ProjectSettings/ProjectVersion.txt": f"m_EditorVersion: {EDITOR_VERSION}\n",
        "ProjectSettings/EditorBuildSettings.asset": HEADER + f"""--- !u!1045 &1
EditorBuildSettings:
  m_ObjectHideFlags: 0
  serializedVersion: 2
  m_Scenes:
  - enabled: 1
    path: Assets/Scenes/CouncilChamber.unity
    guid: {guid('Assets/Scenes/CouncilChamber.unity')}
  m_configObjectGUIDs: []
""",
        "Assets/Models/CouncilChamber.obj": obj_text(ms),
        "Assets/Models/CouncilChamber.obj.meta": meta("Assets/Models/CouncilChamber.obj", model_meta(ms)),
        "Assets/Scenes/CouncilChamber.unity": scene_text(),
        "Assets/Scenes/CouncilChamber.unity.meta": meta("Assets/Scenes/CouncilChamber.unity", DEFAULT),
        "Assets/Scripts/CouncilChamber.cs.meta": meta("Assets/Scripts/CouncilChamber.cs", MONO),
        "Assets/Council/Minutes.md.meta": meta("Assets/Council/Minutes.md", TEXT),
    }
    for name in MATERIALS:
        rel = f"Assets/Materials/{name}.mat"
        out[rel] = material_text(name)
        out[rel + ".meta"] = meta(rel, NATIVE)
    for folder in ("Assets/Council", "Assets/Materials", "Assets/Models", "Assets/Scenes", "Assets/Scripts"):
        out[folder + ".meta"] = meta(folder, FOLDER)
    return out


def main(argv):
    check = "--check" in argv
    stale = []
    for rel, text in sorted(files().items()):
        path = os.path.join(PROJECT, rel)
        try:
            with open(path, encoding="utf-8", newline="") as fh:
                same = fh.read() == text
        except FileNotFoundError:
            same = False
        if same:
            continue
        stale.append(rel)
        if not check:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8", newline="") as fh:
                fh.write(text)
    if check:
        for rel in stale:
            print("out of date:", rel)
        print("UnityProject/ is up to date." if not stale else f"{len(stale)} file(s) out of date.")
        return 1 if stale else 0
    print(f"Wrote {len(stale)} file(s) into UnityProject/ (the rest were already right).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
