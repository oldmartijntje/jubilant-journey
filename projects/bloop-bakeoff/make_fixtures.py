#!/usr/bin/env python3
"""Writes the bake-off's entries: genuine Minecraft Java Edition saves, built with nbt.py's own encoder.

    python3 make_fixtures.py           ->  writes fixtures/*.dat
    python3 make_fixtures.py --check   ->  exits 1 if fixtures/ is not what this script writes

Laid out as Minecraft lays them out (the wiki's "Java Edition level format" and "Player.dat format"):
  flutter-level.dat           a level.dat from the old days (DataVersion 1343, 1.12.2): items have Count (a Byte),
                              Damage (a Short) and tag.display.Name (JSON text)
  dusty-player.dat            a playerdata/<uuid>.dat from 1.21 (DataVersion 3953): items have count (an Int)
                              and components; a shulker box with a minecraft:container, a bundle in the ender chest
  sir-bartholomew-level.dat   a level.dat from 1.16.5 (DataVersion 2586), zlib-compressed rather than gzipped,
                              with an old-style shulker box (tag.BlockEntityTag.Items)
  gerald-level.dat            a level.dat from 1.20.1 (DataVersion 3465) with no baking in it at all (a stack of
                              no bread, which is air) and some dried kelp, which is not kale, honest
  not-a-save.dat              gzip, but of a scone recipe, not of NBT
All gzip headers carry mtime 0, so the files are the same every time.
"""
import gzip
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nbt import Byte, Compound, Double, Float, Int, IntArray, List, Long, Short, String, write  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "fixtures")


def old_item(slot, iid, count, name=None, damage=0):
    it = Compound(Slot=Byte(slot), id=String(iid), Count=Byte(count), Damage=Short(damage))
    if name:
        it["tag"] = Compound(display=Compound(Name=String('{"text":"%s"}' % name)))
    return it


def new_item(iid, count, name=None, slot=None, lore=()):
    it = Compound(id=String(iid), count=Int(count))
    if slot is not None:
        it = Compound(Slot=Byte(slot), **it)
    comps = Compound()
    if name:
        comps["minecraft:custom_name"] = String('"%s"' % name)
    if lore:
        comps["minecraft:lore"] = List(8, [String('"%s"' % line) for line in lore])
    if comps:
        it["components"] = comps
    return it


def player(inventory, ender=(), uuid=(0x0B100B, 0x5E31, 0xC0104, 0x3B10)):
    return Compound(
        DataVersion=Int(3953), Health=Float(20.0), foodLevel=Int(20), XpLevel=Int(7), XpP=Float(0.25),
        Pos=List(6, [Double(12.5), Double(64.0), Double(-3.5)]), Rotation=List(5, [Float(90.0), Float(0.0)]),
        UUID=IntArray(uuid), playerGameType=Int(0), SelectedItemSlot=Int(0),
        Inventory=List(10, inventory), EnderItems=List(10, list(ender)))


def level(name, data_version, version_name, the_player, seed):
    return Compound(Data=Compound(
        version=Int(19133), DataVersion=Int(data_version), LevelName=String(name), GameType=Int(0),
        Difficulty=Byte(1), hardcore=Byte(0), allowCommands=Byte(0), initialized=Byte(1),
        SpawnX=Int(0), SpawnY=Int(64), SpawnZ=Int(0), DayTime=Long(6000), Time=Long(24_000_123),
        LastPlayed=Long(1_765_584_000_000), RandomSeed=Long(seed), raining=Byte(0), thundering=Byte(0),
        Version=Compound(Id=Int(data_version), Name=String(version_name), Snapshot=Byte(0)),
        Player=the_player))


def fixtures():
    flutter = level("Flutter's Lamp-Side Bakery; Est. Tonight", 1343, "1.12.2", Compound(
        DataVersion=Int(1343), Health=Float(20.0), Pos=List(6, [Double(0.5), Double(70.0), Double(0.5)]),
        Inventory=List(10, [
            old_item(0, "minecraft:cookie", 12, "Cookie; mind the lamp"),
            old_item(1, "minecraft:cake", 1, "Cake; with a semicolon on top"),
            old_item(2, "minecraft:bread", 3),
            old_item(3, "minecraft:torch", 64),
            old_item(8, "minecraft:wheat", 9),
        ]), EnderItems=List(0, [])), seed=-4_172_144_997_902_289_642)

    dusty = player(inventory=[
        new_item("minecraft:pumpkin_pie", 4, "Pie; for the archive", slot=0, lore=["Filed under P;", "\U0001f967"]),
        Compound(new_item("minecraft:shulker_box", 1, "Dusty's biscuit drawer", slot=1) | Compound(components=Compound({
            "minecraft:custom_name": String('"Dusty\'s biscuit drawer"'),
            "minecraft:container": List(10, [
                Compound(slot=Int(0), item=new_item("minecraft:cookie", 16, "Cookie;;;")),
                Compound(slot=Int(1), item=new_item("minecraft:sugar", 32)),
            ])}))),
        new_item("minecraft:egg", 3, slot=2),
    ], ender=[
        Compound(new_item("minecraft:bundle", 1, slot=0) | Compound(components=Compound({
            "minecraft:bundle_contents": List(10, [new_item("minecraft:cake", 1, "A cake for later; or now")])}))),
    ])

    bart = level("The Royal Loaf", 2586, "1.16.5", Compound(
        DataVersion=Int(2586), Health=Float(20.0), UUID=IntArray([1, 2, 3, 4]),
        Inventory=List(10, [
            old_item(0, "minecraft:bread", 64, "His Majesty's Bread"),
            old_item(1, "minecraft:bread", 64, "His Majesty's Other Bread"),
            Compound(Slot=Byte(2), id=String("minecraft:white_shulker_box"), Count=Byte(1), tag=Compound(
                BlockEntityTag=Compound(Items=List(10, [old_item(0, "minecraft:cake", 1, "A Very Formal Cake")])))),
        ]), EnderItems=List(0, [])), seed=1987)

    gerald = level("HONK; HONK; HONK", 3465, "1.20.1", Compound(
        DataVersion=Int(3465), Health=Float(20.0),
        Inventory=List(10, [old_item(0, "minecraft:feather", 3), old_item(1, "minecraft:bread", 0),
                            old_item(2, "minecraft:dried_kelp", 5, "Kale (honest)")]),
        EnderItems=List(0, [])), seed=7)

    return {
        "flutter-level.dat": write(flutter),
        "dusty-player.dat": write(dusty),
        "sir-bartholomew-level.dat": write(bart, compress="zlib"),
        "gerald-level.dat": write(gerald),
        "not-a-save.dat": gzip.compress(b"Scones: flour; butter; milk; a pinch of salt; bake at 220.\n", mtime=0),
    }


def _read(name):
    with open(os.path.join(OUT, name), "rb") as f:
        return f.read()


def main(argv):
    files = fixtures()
    if "--check" in argv:
        stale = [n for n, b in files.items() if not os.path.exists(os.path.join(OUT, n)) or _read(n) != b]
        print(f"fixtures/ is stale: {', '.join(stale)}" if stale else "fixtures/ is what make_fixtures.py writes.")
        return 1 if stale else 0
    os.makedirs(OUT, exist_ok=True)
    for n, b in files.items():
        with open(os.path.join(OUT, n), "wb") as f:
            f.write(b)
        print(f"wrote fixtures/{n} ({len(b)} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
