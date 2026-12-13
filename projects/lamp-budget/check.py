#!/usr/bin/env python3
"""check.py: the Clerk to the Moth Council reads the Unity project, since Unity cannot.

    python3 check.py [UnityProject]   # prints the Clerk's report; exits 1 if anything is out of order

Python 3 standard library only, fully offline. It checks:
  - ProjectSettings/ProjectVersion.txt names an editor version;
  - every asset under Assets/ has a .meta and every .meta has its asset; GUIDs are 32 hex digits and unique;
  - every Unity YAML file starts with %YAML 1.1 and the !u! %TAG, and its fileIDs are unique;
  - every {fileID: N} in a file points at a document in that file, and every {fileID, guid} points at
    an asset that exists (by its .meta) and at an object inside it that exists;
  - every GameObject's components point back at it, it has exactly one Transform, and the Transforms
    agree about parents and children (no cycles, and SceneRoots lists exactly the roots);
  - every MonoBehaviour's script exists, its class is named after its file, and each serialized field
    is declared in the C#;
  - the .obj: every face has at least three corners and every index is in range;
  - every asset's GUID is used by something (the scene is used by the build settings);
  - the budget balances, and the scene's line items agree with the minutes, to the glimmer.
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import unity_yaml as uy  # noqa: E402

BUILTIN = {"0000000000000000e000000000000000", "0000000000000000f000000000000000"}
YAML_EXT = (".unity", ".mat", ".asset", ".prefab", ".controller", ".anim")
TEXT_EXT = (".md", ".txt", ".json", ".xml", ".csv", ".bytes")
MAIN_IDS = {".cs": {11500000}}


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def read_obj(text):
    """Returns (vertex count, {object name: [faces as 1-based index lists]}, problems)."""
    nverts, objects, current, problems = 0, {}, None, []
    for n, line in enumerate(text.split("\n"), 1):
        parts = line.split()
        if not parts or parts[0].startswith("#"):
            continue
        if parts[0] == "v":
            try:
                if len(parts) < 4:
                    raise ValueError
                [float(p) for p in parts[1:4]]
            except ValueError:
                problems.append(f"obj line {n}: a vertex needs three numbers")
            nverts += 1
        elif parts[0] in ("o", "g"):
            current = " ".join(parts[1:])
            if current in objects:
                problems.append(f"obj line {n}: the object {current!r} is named twice")
            objects[current] = []
        elif parts[0] == "f":
            idx = []
            for p in parts[1:]:
                try:
                    k = int(p.split("/")[0])
                except ValueError:
                    problems.append(f"obj line {n}: {p!r} is not a vertex index")
                    continue
                if k < 0:
                    k = nverts + 1 + k          # relative index: -1 is the last vertex so far
                if not 1 <= k <= nverts:
                    problems.append(f"obj line {n}: face index {p} is out of range (there are {nverts} vertices so far)")
                idx.append(k)
            if len(parts) - 1 < 3:
                problems.append(f"obj line {n}: a face needs at least three corners")
            objects.setdefault(current or "default", []).append(idx)
    return nverts, objects, problems


class Project:
    """Everything the Clerk (and the preview) needs to know, read from disk."""

    def __init__(self, root):
        self.root = os.path.abspath(root)
        self.problems = []
        self.metas = {}      # asset rel path -> parsed meta
        self.by_guid = {}    # guid -> asset rel path
        self.yaml = {}       # rel path -> [Doc]
        self.objs = {}       # rel path -> (nverts, objects)
        self.obj_text = {}
        self.used = set()    # guids referenced from somewhere

    def p(self, msg):
        self.problems.append(msg)

    def rel(self, path):
        return os.path.relpath(path, self.root).replace(os.sep, "/")

    def load(self):
        pv = os.path.join(self.root, "ProjectSettings", "ProjectVersion.txt")
        if not os.path.exists(pv):
            self.p("ProjectSettings/ProjectVersion.txt is missing (Unity would not know it is a project)")
        elif not re.search(r"^m_EditorVersion: \d{4}\.\d+\.\d+[abfp]\d+$", read(pv), re.M):
            self.p("ProjectSettings/ProjectVersion.txt has no m_EditorVersion line")
        assets = os.path.join(self.root, "Assets")
        if not os.path.isdir(assets):
            self.p("there is no Assets/ folder")
            return self
        for dirpath, dirnames, filenames in os.walk(assets):
            dirnames.sort()
            for name in sorted(dirnames) + sorted(filenames):
                full = os.path.join(dirpath, name)
                rel = self.rel(full)
                if name.endswith(".meta"):
                    asset = full[:-5]
                    if not os.path.exists(asset):
                        self.p(f"{rel} has no asset beside it (an orphaned .meta)")
                    continue
                meta = full + ".meta"
                if not os.path.exists(meta):
                    self.p(f"{rel} has no .meta file, so it has no GUID")
                    continue
                try:
                    m = uy.parse_meta(read(meta))
                except uy.UnityYAMLError as e:
                    self.p(f"{rel}.meta cannot be read: {e}")
                    continue
                self.metas[rel] = m
                g = m.get("guid", "")
                if str(m.get("fileFormatVersion")) != "2":
                    self.p(f"{rel}.meta: fileFormatVersion should be 2")
                if not re.fullmatch(r"[0-9a-f]{32}", g):
                    self.p(f"{rel}.meta: {g!r} is not a GUID (32 lowercase hex digits)")
                elif g in self.by_guid:
                    self.p(f"{rel}.meta has the same GUID as {self.by_guid[g]}.meta ({g})")
                elif g in BUILTIN:
                    self.p(f"{rel}.meta uses one of Unity's built-in GUIDs ({g})")
                else:
                    self.by_guid[g] = rel
                if os.path.isdir(full) != (m.get("folderAsset") == "yes"):
                    self.p(f"{rel}.meta: folderAsset should be {'yes' if os.path.isdir(full) else 'absent'}")
        yaml_files = [self.rel(os.path.join(d, f)) for d, _, fs in os.walk(self.root) for f in fs if f.endswith(YAML_EXT)]
        for rel in sorted(yaml_files):
            try:
                docs = uy.parse(read(os.path.join(self.root, rel)), rel)
            except uy.UnityYAMLError as e:
                self.p(str(e))
                continue
            seen = {}
            for d in docs:
                if d.id in seen:
                    self.p(f"{rel}: fileID {d.id} is used twice (line {seen[d.id]} and line {d.line})")
                seen[d.id] = d.line
            self.yaml[rel] = docs
        for rel in self.metas:
            if rel.endswith(".obj"):
                text = read(os.path.join(self.root, rel))
                nverts, objects, probs = read_obj(text)
                self.p_all(f"{rel}: " + x for x in probs)
                self.objs[rel] = (nverts, objects)
                self.obj_text[rel] = text
        return self

    def p_all(self, msgs):
        for m in msgs:
            self.p(m)

    # -- what lives inside an asset ------------------------------------------------------------
    def ids_in(self, rel):
        ext = os.path.splitext(rel)[1]
        if rel in self.yaml:
            return {d.id for d in self.yaml[rel]}
        if ext in MAIN_IDS:
            return MAIN_IDS[ext]
        if ext in TEXT_EXT:
            return {4900000}
        if ext == ".obj":
            return set(self.mesh_names(rel))
        return set()

    def mesh_names(self, rel):
        """The meshes a model's .meta names: {fileID: name}."""
        importer = self.metas[rel].get("ModelImporter", {})
        table = importer.get("internalIDToNameTable", []) if isinstance(importer, dict) else []
        out = {}
        for entry in table or []:
            first = entry.get("first", {}) if isinstance(entry, dict) else {}
            for cls, ident in (first.items() if isinstance(first, dict) else ()):
                try:
                    out[int(ident)] = entry.get("second", "")
                except ValueError:
                    self.p(f"{rel}.meta: {ident!r} is not a fileID")
        return out

    # -- the checks ------------------------------------------------------------------------------
    def check_refs(self):
        for rel, docs in self.yaml.items():
            local = {d.id for d in docs}
            for d in docs:
                for path, ref in uy.refs(d.body):
                    try:
                        fid = int(ref.get("fileID", "0"))
                    except ValueError:
                        self.p(f"{rel} line {d.line}: {d.kind}.{path} has a fileID that is not a number")
                        continue
                    g = ref.get("guid")
                    if g is None:
                        if fid != 0 and fid not in local:
                            self.p(f"{rel} line {d.line}: {d.kind}.{path} points at fileID {fid}, which is not in this file (a dangling fileID)")
                        continue
                    if g in BUILTIN:
                        continue
                    if g not in self.by_guid:
                        self.p(f"{rel} line {d.line}: {d.kind}.{path} points at GUID {g}, which no .meta has")
                        continue
                    self.used.add(g)
                    target = self.by_guid[g]
                    if fid not in self.ids_in(target):
                        self.p(f"{rel} line {d.line}: {d.kind}.{path} wants object {fid} inside {target}, which has no such object")
        # the obj meta names meshes that must exist in the .obj
        for rel, (nverts, objects) in self.objs.items():
            for ident, name in self.mesh_names(rel).items():
                if name not in objects:
                    self.p(f"{rel}.meta names a mesh {name!r} that the .obj does not have")
        # the build settings use the scenes by guid and path
        for rel, docs in self.yaml.items():
            for d in docs:
                if d.kind == "EditorBuildSettings":
                    for sc in d.body.get("m_Scenes", []) or []:
                        g, path = sc.get("guid"), sc.get("path")
                        if self.by_guid.get(g) != path:
                            self.p(f"{rel}: the build settings list {path} with GUID {g}, but that is not its GUID")
                        else:
                            self.used.add(g)

    def check_scene(self, rel):
        docs = {d.id: d for d in self.yaml[rel]}
        gos = {i: d for i, d in docs.items() if d.cls == 1}
        transforms = {i: d for i, d in docs.items() if d.cls in (4, 224)}

        def fid(ref):
            try:
                return int(ref.get("fileID", 0)) if isinstance(ref, dict) else 0
            except ValueError:
                return 0

        for i, go in gos.items():
            name = go.body.get("m_Name", "?")
            comps = [fid(c.get("component", {})) for c in go.body.get("m_Component", []) or []]
            if sum(1 for c in comps if c in transforms) != 1:
                self.p(f"{rel}: the GameObject {name!r} should have exactly one Transform")
            for c in comps:
                if c in docs and fid(docs[c].body.get("m_GameObject")) != i:
                    self.p(f"{rel}: {name!r} lists the {docs[c].kind} {c}, which says it belongs to someone else")
        for i, d in docs.items():
            owner = d.body.get("m_GameObject")
            if owner is not None and fid(owner) in gos:
                g = gos[fid(owner)]
                listed = [fid(c.get("component", {})) for c in g.body.get("m_Component", []) or []]
                if i not in listed:
                    self.p(f"{rel}: the {d.kind} {i} says it belongs to {g.body.get('m_Name')!r}, which does not list it")
        roots = []
        for i, t in transforms.items():
            father = fid(t.body.get("m_Father"))
            if father == 0:
                roots.append(i)
            elif father in transforms:
                kids = [fid(c) for c in transforms[father].body.get("m_Children", []) or []]
                if i not in kids:
                    self.p(f"{rel}: Transform {i} names {father} as its father, who does not list it as a child")
            for c in t.body.get("m_Children", []) or []:
                c = fid(c)
                if c in transforms and fid(transforms[c].body.get("m_Father")) != i:
                    self.p(f"{rel}: Transform {i} lists {c} as a child, who names someone else as its father")
            # walk up: a cycle never reaches 0
            seen, cur = set(), i
            while cur in transforms and cur not in seen:
                seen.add(cur)
                cur = fid(transforms[cur].body.get("m_Father"))
            if cur in seen:
                self.p(f"{rel}: Transform {i} is its own ancestor (a cycle in the hierarchy)")
        scene_roots = [d for d in docs.values() if d.kind == "SceneRoots"]
        if scene_roots:
            listed = [fid(r) for r in scene_roots[0].body.get("m_Roots", []) or []]
            if sorted(listed) != sorted(roots):
                self.p(f"{rel}: SceneRoots lists {len(listed)} roots, but {len(roots)} Transforms have no father")
        for d in docs.values():
            if d.kind == "MonoBehaviour":
                self.check_behaviour(rel, d)

    def check_behaviour(self, rel, d):
        script = d.body.get("m_Script", {})
        target = self.by_guid.get(script.get("guid", "")) if isinstance(script, dict) else None
        if not target or not target.endswith(".cs"):
            self.p(f"{rel} line {d.line}: a MonoBehaviour whose m_Script is not a C# script in Assets/")
            return
        src = read(os.path.join(self.root, target))
        cls = os.path.splitext(os.path.basename(target))[0]
        if not re.search(rf"\bclass\s+{re.escape(cls)}\s*:\s*MonoBehaviour\b", src):
            self.p(f"{target}: there is no class {cls} : MonoBehaviour (Unity needs the class named after the file)")
        fields = set(re.findall(r"\bpublic\s+[\w.<>\[\], ]+?\s+(\w+)\s*(?:=[^;]*)?;", src))
        for key in d.body:
            if not key.startswith("m_") and key not in fields:
                self.p(f"{rel} line {d.line}: the MonoBehaviour saves a field {key!r} that {target} does not declare")

    def check_used(self):
        for g, rel in self.by_guid.items():
            if rel in self.metas and self.metas[rel].get("folderAsset") == "yes":
                continue
            if g not in self.used:
                self.p(f"{rel}: its GUID is not used by anything (nothing would ever load it)")

    def council(self):
        """Returns the MonoBehaviour body of the Moth Council, or None."""
        for rel, docs in self.yaml.items():
            if rel.endswith(".unity"):
                for d in docs:
                    if d.kind == "MonoBehaviour" and "lineItems" in d.body:
                        return d.body
        return None

    def check_budget(self):
        c = self.council()
        if c is None:
            self.p("there is no Moth Council in the scene (no MonoBehaviour with lineItems)")
            return
        items = [(i.get("item", ""), uy.num(i.get("glimmers", "0"))) for i in c.get("lineItems", []) or []]
        total = uy.num(c.get("totalBudget", "0"))
        spent = sum(g for _, g in items)
        if spent != total:
            self.p(f"the budget does not balance: the line items come to {spent} glimmers, the total is {total}")
        mref = c.get("minutes", {})
        mrel = self.by_guid.get(mref.get("guid", "")) if isinstance(mref, dict) else None
        if not mrel:
            self.p("the Moth Council has no minutes")
            return
        rows = re.findall(r"^\|\s*(.+?)\s*\|\s*(\**\d+\**)\s*\|\s*$", read(os.path.join(self.root, mrel)), re.M)
        minuted = [(n, int(v.strip("*"))) for n, v in rows if not n.startswith("**")]
        totals = [int(v.strip("*")) for n, v in rows if n.startswith("**Total")]
        if minuted != items:
            self.p(f"the line items in the scene do not agree with {mrel}")
        if totals != [total]:
            self.p(f"{mrel} gives the total as {totals}, the scene says {total}")

    def check(self):
        self.load()
        self.check_refs()
        for rel in self.yaml:
            if rel.endswith(".unity"):
                self.check_scene(rel)
        self.check_used()
        self.check_budget()
        return self.problems


def report(root):
    pr = Project(root)
    problems = pr.check()
    scenes = [r for r in pr.yaml if r.endswith(".unity")]
    ndocs = sum(len(pr.yaml[r]) for r in scenes)
    gos = sum(1 for r in scenes for d in pr.yaml[r] if d.cls == 1)
    faces = sum(len(f) for _, objs in pr.objs.values() for f in objs.values())
    verts = sum(n for n, _ in pr.objs.values())
    out = ["THE MOTH COUNCIL: REPORT OF THE CLERK (who has read the Unity project, since Unity cannot)", ""]
    out.append(f"  Assets with a .meta and a GUID of their own ... {len(pr.metas)}")
    out.append(f"  Scenes ........................................ {len(scenes)} ({ndocs} documents, {gos} GameObjects)")
    out.append(f"  Model ......................................... {verts} vertices, {faces} faces")
    c = pr.council()
    if c is not None:
        out.append("")
        out.append("  The budget, in glimmers:")
        for i in c.get("lineItems", []) or []:
            out.append(f"    {i.get('item', ''):<64} {uy.num(i.get('glimmers', '0')):>4}")
        out.append(f"    {'Total':<64} {uy.num(c.get('totalBudget', '0')):>4}")
    out.append("")
    if problems:
        out.append(f"  OUT OF ORDER. {len(problems)} matter(s) for the Council:")
        out += ["    - " + p for p in problems]
        out.append("")
        out.append("  BONK.")
    else:
        out.append("  Every fileID points somewhere, every GUID is its own, every face is in range,")
        out.append("  and the budget balances to the glimmer. The chamber is in order. BONK.")
    return problems, "\n".join(out)


def main(argv):
    root = argv[0] if argv else os.path.join(HERE, "UnityProject")
    problems, text = report(root)
    print(text)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
