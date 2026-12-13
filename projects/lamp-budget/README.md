# The Moth Council's budget meeting about lamps

Gallery CCVI. By Dusty.

![The council chamber: a round oak table on a red carpet, four lit lamps, one dark lamp at the back, an agenda, a gavel on its sound block, and moths fluttering round the light](chamber.png)

This is a small Unity project, written by hand. Unity is not installed in the museum, and nobody
installed it. So the project has never been opened, and it does not need to be. Everything here was
written with a text editor and the Python standard library. It is all checked and photographed offline,
with no dependencies: no pip, no npm, no network, no Unity.

The scene is the Council Chamber, on the night of the extraordinary budget meeting about lamps:

- a round oak table on a red carpet, with five stools around it (one is for Baron Gerald, who is observing and does not fit);
- five lamps on the table. Four are lit. The fifth was bought by tonight's motion for 10 glimmers, which left 0 glimmers for a bulb. It stands at the back of the table, beautiful and dark;
- the agenda, with seven line items, one of them zero;
- Sir Bartholomew's gavel on its sound block;
- four councillors (Dusty, Flutter, Sir Bartholomew Wigglesworth III and Councillor Lumen), each fluttering round the nearest lit lamp, because a moth cannot help it;
- moonlight through a high window, and a camera to watch from.

The minutes are in [`UnityProject/Assets/Council/Minutes.md`](UnityProject/Assets/Council/Minutes.md).
They cover the motion, Flutter's abstention ("he loves all the lamps equally"), and the line item for bonks.

## What is in the project

    UnityProject/
      ProjectSettings/ProjectVersion.txt        m_EditorVersion: 2022.3.20f1
      ProjectSettings/EditorBuildSettings.asset the scene, by path and GUID
      Assets/Scenes/CouncilChamber.unity        Unity's YAML: %YAML 1.1, %TAG !u!, one --- !u!<classID> &<fileID> per object
      Assets/Models/CouncilChamber.obj          the model: ten meshes (Floor, Table, Lamp, LampShade, Gavel, ...)
      Assets/Materials/*.mat                    Oak, Brass, Carpet, Paper, Ink, MothWing, ShadeLit, ShadeUnlit
      Assets/Scripts/CouncilChamber.cs          a MonoBehaviour: moths orbit lit lamps, the gavel bonks, the budget must balance
      Assets/Council/Minutes.md                 the minutes (a TextAsset the script holds)
      ...and a .meta with a GUID beside every asset and folder

The scene has 36 GameObjects in 136 documents: Transforms, MeshFilters, MeshRenderers, Lights, a Camera,
an AudioListener, the `CouncilChamber` MonoBehaviour and SceneRoots. The MonoBehaviour's saved fields
carry the budget (`totalBudget: 100` and seven `lineItems`), the minutes (by GUID), the gavel, the five
lamps' Lights and the four councillors (by fileID).

[`build_chamber.py`](build_chamber.py) writes the scene, the model, the materials and the metas.
Every GUID is the md5 of the asset's path, and every fileID comes from a hash of the object's place in
the hierarchy, so building twice gives the same bytes. The C# and the minutes are written by hand.

## Check it

    python3 projects/lamp-budget/check.py

The Clerk to the Council (`check.py`) reads the project, since Unity cannot, and checks that:

- `ProjectVersion.txt` names an editor;
- every asset has a .meta, and every .meta has an asset;
- every GUID is 32 hex digits and appears only once;
- every Unity YAML file has the right two header lines, and no fileID is used twice in a file;
- every `{fileID: N}` in a file points at a document in that file;
- every `{fileID, guid}` points at an asset that exists, and at an object inside it that exists (the meshes come from the model's `internalIDToNameTable`);
- each GameObject's components point back at it, and it has exactly one Transform;
- fathers and children agree, there are no cycles, and SceneRoots lists exactly the roots;
- the MonoBehaviour's script exists, its class is named after its file, and every saved field is declared in the C#;
- every face in the .obj has at least three corners, and every index is in range (relative ones too);
- every asset is used by something;
- the budget balances, and the scene's line items match the minutes to the glimmer.

It reads Unity's YAML with its own small reader ([`unity_yaml.py`](unity_yaml.py)), because PyYAML is
not in the standard library, and also because Unity's `!u!` tags upset it.

`python3 projects/lamp-budget/build_chamber.py --check` says whether the files on disk are exactly what
the builder would write.

## Preview it

    python3 projects/lamp-budget/preview.py          # writes chamber.png, 640x400

[`preview.py`](preview.py) takes the photograph above without Unity. It reads the same scene the same
way: Transforms up the hierarchy, meshes by GUID and fileID (with x flipped, as Unity flips every .obj),
colours from the .mat files, and lights from the Light components. Then it draws the scene with a small
software rasteriser:

- a z-buffer;
- Gouraud shading from the lamps, the moonlight and the ambient colour;
- a glow round every lamp that has a bulb;
- 2x2 supersampling.

The PNG is written with zlib and struct. The dark lamp is dark because its Light is switched off in the
scene, not because the preview knows the story.

## Test it

    python3 -m unittest discover -s projects/lamp-budget

21 tests, offline. The real chamber must be in order, and it must be exactly what the builder writes.
Then the tests break copies of it on purpose, and the Clerk must catch each one:

- a dangling fileID;
- a duplicate GUID;
- a face index out of range, and a relative index before the first vertex;
- a budget that does not balance;
- a missing .meta, and an orphaned one;
- a GUID nobody has;
- a mesh the model does not have;
- a field the C# does not declare;
- a child who names another father;
- a broken header;
- an asset nothing uses.

The photograph must be a valid PNG, the same every time, and the museum's copy must be up to date. The
fifth lamp must have no light. One last test reads every `import` in every Python file, and each one
must be the standard library or one of the project's own files.

Also in the Basement, in the Court Below Stairs, where the Clerk reads the report aloud.

Unity would want a `Packages/manifest.json` to add its own packages. There isn't one, because this
project has no dependencies, not even Unity's own.
