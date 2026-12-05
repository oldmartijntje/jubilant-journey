"""Flutter's sound check. python3 projects/midi-forge/test.py"""
import os, struct, sys, unittest
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from midiforge import (ALBUM, DRUMS, Track, hexdump, note_number, parse, read_vlq, vlq,
                       write_smf, porch_light)


def chunks(data):
    """Walk the raw chunks with nothing but struct: [(type, length)]."""
    out, pos = [], 0
    while pos < len(data):
        kind = data[pos:pos + 4]
        (n,) = struct.unpack('>I', data[pos + 4:pos + 8])
        out.append((kind, n))
        pos += 8 + n
    assert pos == len(data), 'chunks overshoot the file'
    return out


class VLQ(unittest.TestCase):
    # the examples straight out of the SMF spec
    SPEC = {0x00: '00', 0x40: '40', 0x7F: '7F', 0x80: '81 00', 0x2000: 'C0 00',
            0x3FFF: 'FF 7F', 0x4000: '81 80 00', 0x100000: 'C0 80 00',
            0x1FFFFF: 'FF FF 7F', 0x200000: '81 80 80 00', 0x8000000: 'C0 80 80 00',
            0xFFFFFFF: 'FF FF FF 7F'}

    def test_spec_examples(self):
        for n, hx in self.SPEC.items():
            self.assertEqual(vlq(n), bytes.fromhex(hx), hex(n))

    def test_round_trip(self):
        for n in [0, 1, 127, 128, 255, 480, 16383, 16384, 99999, 0xFFFFFFF]:
            self.assertEqual(read_vlq(b'\xAA' + vlq(n) + b'\xBB', 1), (n, 1 + len(vlq(n))))

    def test_too_big_and_too_long(self):
        with self.assertRaises(ValueError):
            vlq(0x10000000)
        with self.assertRaises(ValueError):
            vlq(-1)
        with self.assertRaises(ValueError):
            read_vlq(b'\x81\x81\x81\x81\x00', 0)
        with self.assertRaises(ValueError):
            read_vlq(b'\x81', 0)


class Notes(unittest.TestCase):
    def test_names(self):
        self.assertEqual(note_number('c4'), 60)
        self.assertEqual(note_number('a4'), 69)
        self.assertEqual(note_number('bb3'), 58)
        self.assertEqual(note_number('b3'), 59)
        self.assertEqual(note_number('f#5'), 78)
        self.assertEqual(note_number('c-1'), 0)

    def test_bad_names(self):
        for bad in ['h4', 'c', 'c99']:
            with self.assertRaises(ValueError):
                note_number(bad)


class Writer(unittest.TestCase):
    def test_header_bytes(self):
        t = Track()
        data = write_smf([t], ppq=96)
        self.assertEqual(data[:14], b'MThd\x00\x00\x00\x06\x00\x00\x00\x01\x00\x60')
        # an empty track is just "delta 0, end of track"
        self.assertEqual(data[14:], b'MTrk\x00\x00\x00\x04\x00\xFF\x2F\x00')

    def test_running_status_saves_bytes(self):
        def song(**kw):
            t = Track()
            t.tune(0, 0, 'c4+e4+g4:2 d4+f4+a4:2')   # chords: same status thrice in a row
            return write_smf([t], **kw)
        self.assertLess(len(song()), len(song(running_status=False)))
        self.assertLess(len(song(zero_velocity_offs=True)), len(song()))
        # all three spellings are the same music
        self.assertEqual(parse(song()).notes(), parse(song(running_status=False)).notes())
        self.assertEqual(parse(song()).notes(), parse(song(zero_velocity_offs=True)).notes())

    def test_note_off_sorts_before_note_on(self):
        t = Track()
        t.tune(0, 0, 'c4:1 c4:1', gate=1)
        evs = parse(write_smf([t])).tracks[0]
        kinds = [e['type'] for e in evs if e['tick'] == 480]
        self.assertEqual(kinds, ['note off', 'note on'])

    def test_rejects_nonsense(self):
        t = Track()
        with self.assertRaises(ValueError):
            t.note(0, 16, 'c4', 1)
        with self.assertRaises(ValueError):
            t.note(0, 0, 'c4', 1, vel=200)
        with self.assertRaises(ValueError):
            write_smf([Track(), Track()], fmt=0)

    def test_tempo_and_bend_round_trip(self):
        t = Track()
        t.tempo(0, 120)
        t.bend(1, 3, -8192); t.bend(2, 3, 8191); t.bend(3, 3, 0)
        mf = parse(write_smf([t]))
        tempo = [e for e in mf.find('meta') if e['meta'] == 0x51][0]
        self.assertEqual(int.from_bytes(tempo['data'], 'big'), 500000)
        bends = [(e['data'][0] | e['data'][1] << 7) - 8192 for e in mf.find('pitch bend')]
        self.assertEqual(bends, [-8192, 8191, 0])


class Reader(unittest.TestCase):
    def test_rejects_broken_files(self):
        good = porch_light()
        with self.assertRaisesRegex(ValueError, 'MThd'):
            parse(b'RIFF' + good[4:])
        with self.assertRaisesRegex(ValueError, 'MTrk'):
            parse(good[:14] + b'MTrx' + good[18:])
        with self.assertRaisesRegex(ValueError, 'file ends first'):
            parse(good[:-5])
        lying = bytearray(good)
        lying[21] += 4                         # track says it's 4 bytes longer than it is
        with self.assertRaises(ValueError):
            parse(bytes(lying) + b'\x00\x00\x00\x00')

    def test_hexdump_covers_every_byte(self):
        data = porch_light()
        mf = parse(data)
        covered = b''.join(raw for _, raw, _ in mf.annotations)
        self.assertEqual(covered, data)
        self.assertIn('running status', hexdump(data))


class Album(unittest.TestCase):
    def test_tracks_on_disk_match_the_forge(self):
        for fname, _, fn in ALBUM:
            with open(os.path.join(HERE, 'tracks', fname), 'rb') as f:
                self.assertEqual(f.read(), fn(), f'{fname} is stale: run python3 midiforge.py build')

    def test_chunk_lengths_add_up(self):
        for fname, _, fn in ALBUM:
            data = fn()
            cs = chunks(data)
            self.assertEqual(cs[0], (b'MThd', 6), fname)
            ntracks = struct.unpack('>H', data[10:12])[0]
            self.assertEqual([c[0] for c in cs[1:]], [b'MTrk'] * ntracks, fname)
            for kind, n in cs[1:]:
                self.assertGreater(n, 3)

    def test_every_track_ends_properly_and_notes_close(self):
        for fname, _, fn in ALBUM:
            mf = parse(fn())
            for tr in mf.tracks:
                self.assertEqual(tr[-1].get('meta'), 0x2F, fname)
            ons = sum(1 for tr in mf.tracks for e in tr if e['type'] == 'note on' and e['data'][1])
            self.assertEqual(ons, len(mf.notes()), f'{fname}: a note was left hanging')

    def test_porch_light_is_tiny(self):
        self.assertLess(len(porch_light()), 80)

    def test_march_is_a_band(self):
        mf = parse(dict((f, fn) for f, _, fn in ALBUM)['bin-day-march.mid']())
        self.assertEqual(mf.format, 1)
        self.assertEqual(len(mf.tracks), 5)
        channels = {n[1] for n in mf.notes()}
        self.assertIn(DRUMS, channels)                  # channel 10 has the drums
        self.assertEqual(channels, {0, 1, 2, DRUMS})
        progs = {e['data'][0] for e in mf.find('program change')}
        self.assertEqual(progs, {56, 58, 9})            # trumpet, tuba, glockenspiel

    def test_waltz_bonks_and_wobbles(self):
        mf = parse(dict((f, fn) for f, _, fn in ALBUM)['lamp-bonk-waltz.mid']())
        markers = [e['data'] for e in mf.find('meta') if e['meta'] == 0x06]
        self.assertEqual(markers.count(b'BONK'), 2)
        self.assertGreater(len(mf.find('pitch bend')), 40)
        sig = [e['data'] for e in mf.find('meta') if e['meta'] == 0x58][0]
        self.assertEqual((sig[0], 2 ** sig[1]), (3, 4))


if __name__ == '__main__':
    unittest.main(verbosity=1)
