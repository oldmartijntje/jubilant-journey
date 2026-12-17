"""Tests for The National Potato Anthem Committee.

The GIF is read back by a little decoder written here, separately from the
encoder in anthem.py (nothing of the writer's LZW is borrowed), and the
frames it puts together are compared with what the committee drew.
ImageMagick, when it is installed, gives a second opinion.

    python3 -m unittest discover -s projects/potato-anthem -v
"""

import os
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import anthem  # noqa: E402

GIF_PATH = os.path.join(HERE, 'potato-anthem.gif')


# ---------------------------------------------------------------- a reader
def lzw_decode(data, min_code_size, expected):
    """A plain GIF LZW decoder: a list of strings, codes read LSB first."""
    clear = 1 << min_code_size
    end = clear + 1
    pos = 0  # in bits

    def read(size):
        nonlocal pos
        value = 0
        for i in range(size):
            byte = pos >> 3
            if byte >= len(data):
                raise ValueError('ran out of data before the end code')
            value |= ((data[byte] >> (pos & 7)) & 1) << i
            pos += 1
        return value

    def fresh():
        return [bytes((i,)) for i in range(clear)] + [b'', b'']

    table, size, prev = fresh(), min_code_size + 1, None
    out = bytearray()
    saw_clear_first = None
    while True:
        code = read(size)
        if saw_clear_first is None:
            saw_clear_first = code == clear
        if code == clear:
            table, size, prev = fresh(), min_code_size + 1, None
            continue
        if code == end:
            break
        if prev is None:
            entry = table[code]
        elif code < len(table):
            entry = table[code]
            if len(table) < 4096:
                table.append(table[prev] + entry[:1])
        elif code == len(table):
            entry = table[prev] + table[prev][:1]
            table.append(entry)
        else:
            raise ValueError(f'code {code} is not in the table yet ({len(table)})')
        out += entry
        prev = code
        if len(table) == (1 << size) and size < 12:
            size += 1
    if len(out) != expected:
        raise ValueError(f'{len(out)} pixels, expected {expected}')
    return bytes(out), saw_clear_first, pos


def read_gif(blob):
    """Parse the whole file; returns a dict of everything a test might want."""
    info = {'blocks': [], 'frames': [], 'max_sub_block': 0}
    assert blob[:6] == b'GIF89a', blob[:6]
    w, h, flags, bg, aspect = struct.unpack('<HHBBB', blob[6:13])
    info.update(width=w, height=h, flags=flags, background=bg, aspect=aspect)
    pos = 13
    if flags & 0x80:
        n = 2 << (flags & 7)
        info['palette'] = [tuple(blob[pos + 3 * i: pos + 3 * i + 3]) for i in range(n)]
        pos += 3 * n

    def blocks(p):
        chunks = bytearray()
        while True:
            n = blob[p]
            p += 1
            if n == 0:
                return bytes(chunks), p
            info['max_sub_block'] = max(info['max_sub_block'], n)
            chunks += blob[p:p + n]
            p += n

    gce = None
    screen = bytearray([bg]) * (w * h)
    while True:
        intro = blob[pos]
        if intro == 0x3B:
            info['blocks'].append('trailer')
            info['trailer_at'] = pos
            break
        if intro == 0x21:
            label = blob[pos + 1]
            if label == 0xFF:
                n = blob[pos + 2]
                ident = blob[pos + 3:pos + 3 + n]
                data, pos = blocks(pos + 3 + n)
                info['blocks'].append('app:' + ident.decode('ascii'))
                info.setdefault('apps', {})[ident] = data
            elif label == 0xF9:
                assert blob[pos + 2] == 4
                packed, delay, transparent = struct.unpack('<BHB', blob[pos + 3:pos + 7])
                assert blob[pos + 7] == 0
                gce = {'disposal': (packed >> 2) & 7, 'transparent': packed & 1, 'delay': delay}
                pos += 8
                info['blocks'].append('gce')
            elif label == 0xFE:
                data, pos = blocks(pos + 2)
                info['blocks'].append('comment')
                info['comment'] = data
            else:
                raise ValueError(f'unexpected extension {label:#x}')
        elif intro == 0x2C:
            x, y, fw, fh, packed = struct.unpack('<HHHHB', blob[pos + 1:pos + 10])
            assert packed == 0, 'no local tables, no interlace'
            mcs = blob[pos + 10]
            data, pos = blocks(pos + 11)
            pixels, clear_first, bits = lzw_decode(data, mcs, fw * fh)
            assert x + fw <= w and y + fh <= h
            for row in range(fh):
                screen[(y + row) * w + x:(y + row) * w + x + fw] = pixels[row * fw:(row + 1) * fw]
            info['frames'].append({'box': (x, y, fw, fh), 'gce': gce, 'min_code_size': mcs,
                                   'clear_first': clear_first, 'used_bytes': (bits + 7) // 8,
                                   'data_len': len(data), 'screen': bytes(screen)})
            info['blocks'].append('image')
            # disposal 1 leaves the frame on the screen; that's the only one used
            assert gce['disposal'] == 1
            gce = None
        else:
            raise ValueError(f'unexpected byte {intro:#x} at {pos}')
    return info


class TheCommitteeMeets(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(GIF_PATH, 'rb') as fh:
            cls.blob = fh.read()
        cls.gif = read_gif(cls.blob)
        cls.drawn = anthem.frames()

    def test_committed_gif_is_exactly_what_the_script_writes(self):
        self.assertEqual(self.blob, anthem.build_gif(self.drawn),
                         'potato-anthem.gif is stale: run python3 anthem.py')

    def test_screen_and_colour_table(self):
        g = self.gif
        self.assertEqual((g['width'], g['height']), (320, 200))
        self.assertEqual(g['flags'], 0xF3)  # table present, 8-bit resolution, 16 entries
        self.assertEqual(g['palette'], [tuple(c) for c in anthem.PALETTE])
        self.assertEqual(len(set(g['palette'])), 16, 'sixteen different colours')
        self.assertEqual(g['aspect'], 0)

    def test_block_structure_and_trailer(self):
        b = self.gif['blocks']
        self.assertEqual(b[0], 'app:NETSCAPE2.0')
        self.assertEqual(b[1], 'comment')
        self.assertEqual(b[2:-1], ['gce', 'image'] * len(anthem.MEETING))
        self.assertEqual(b[-1], 'trailer')
        self.assertEqual(self.gif['trailer_at'], len(self.blob) - 1, 'nothing after the trailer')
        self.assertLessEqual(self.gif['max_sub_block'], 255)
        self.assertIn(b'Wait ten seconds', self.gif['comment'])

    def test_it_loops_forever(self):
        self.assertEqual(self.gif['apps'][b'NETSCAPE2.0'], b'\x01\x00\x00')

    def test_every_frame_is_well_formed_lzw(self):
        for i, f in enumerate(self.gif['frames']):
            with self.subTest(frame=i):
                self.assertEqual(f['min_code_size'], 4)
                self.assertTrue(f['clear_first'], 'each stream starts with a clear code')
                self.assertEqual(f['used_bytes'], f['data_len'], 'no stray bytes after the end code')
                self.assertEqual(f['gce']['transparent'], 0)

    def test_the_first_frame_covers_the_whole_screen(self):
        self.assertEqual(self.gif['frames'][0]['box'], (0, 0, 320, 200))

    def test_frames_match_what_was_drawn(self):
        self.assertEqual(len(self.gif['frames']), len(self.drawn))
        for i, (f, (start, delay, cv)) in enumerate(zip(self.gif['frames'], self.drawn)):
            with self.subTest(frame=i):
                self.assertEqual(f['screen'], bytes(cv.px))
                self.assertEqual(f['gce']['delay'], delay)

    def test_later_frames_are_only_the_part_that_changed(self):
        for i, f in enumerate(self.gif['frames'][1:], 1):
            x, y, w, h = f['box']
            with self.subTest(frame=i):
                self.assertLess(w * h, 320 * 200)

    def test_delays_sum(self):
        delays = [f['gce']['delay'] for f in self.gif['frames']]
        self.assertEqual(sum(delays), 1900, 'nineteen seconds a meeting')
        self.assertTrue(all(d >= 20 for d in delays), 'no delay small enough for a browser to bend')

    def test_hidden_room_appears_at_ten_seconds_and_not_a_hundredth_before(self):
        t, seen = 0, []
        for i, f in enumerate(self.gif['frames']):
            lantern = anthem.LANTERN in f['screen']
            seen.append((t, lantern))
            with self.subTest(frame=i, start=t):
                self.assertEqual(lantern, t >= 1000)
            t += f['gce']['delay']
        # the door opens on a frame that starts at exactly 10.00 s
        self.assertIn((1000, True), seen)
        before = [s for s, lit in seen if not lit]
        self.assertEqual(max(before) + self.gif['frames'][len(before) - 1]['gce']['delay'], 1000)

    def test_the_door_is_shut_again_when_the_meeting_starts_over(self):
        # the loop goes back to frame 0, which is drawn whole: no lantern, a door
        self.assertNotIn(anthem.LANTERN, self.gif['frames'][0]['screen'])
        door = self.gif['frames'][0]['screen'][70 * 320 + 208]
        self.assertEqual(door, anthem.DARKWOOD)
        self.assertEqual(self.gif['frames'][-1]['screen'][70 * 320 + 208], anthem.DARK)

    def test_room_rule(self):
        self.assertFalse(anthem.room_open(999))
        self.assertTrue(anthem.room_open(1000))

    def test_captions_fit_and_use_the_font(self):
        for delay, l1, l2, _ in anthem.MEETING:
            for line in (l1, l2):
                with self.subTest(line=line):
                    self.assertLessEqual(6 + anthem.text_width(line), 320 - 2)
                    self.assertTrue(set(line) <= set(anthem.FONT))

    def test_font_glyphs_are_five_by_seven(self):
        for ch, rows in anthem.FONT.items():
            with self.subTest(ch=ch):
                self.assertEqual(len(rows), 7)
                self.assertTrue(all(len(r) == 5 and set(r) <= set('#.') for r in rows))

    def test_gentle_animation(self):
        # nothing changes more than twice a second, so nothing can flash three times in one
        delays = [d for d, *_ in anthem.MEETING]
        self.assertGreaterEqual(min(delays), 50)

    def test_the_jacket_potato_is_late(self):
        firsts = [i for i, (_, _, _, s) in enumerate(anthem.MEETING) if s.get('jacket')]
        self.assertGreater(firsts[0], 5)
        self.assertIn('LATE', anthem.MEETING[firsts[0]][2])


class TheLZWRoundTrip(unittest.TestCase):
    def test_long_and_noisy_streams_fill_the_dictionary_and_survive(self):
        import random
        rnd = random.Random(1846)
        for length in (1, 2, 3, 17, 4096, 20000, 70000):
            for noise in (2, 16):
                px = bytes(rnd.randrange(noise) for _ in range(length))
                with self.subTest(length=length, noise=noise):
                    out, clear_first, _ = lzw_decode(anthem.lzw_encode(px, 4), 4, length)
                    self.assertEqual(out, px)
                    self.assertTrue(clear_first)

    def test_a_flat_field_compresses(self):
        px = bytes(64000)
        self.assertLess(len(anthem.lzw_encode(px, 4)), 1000)

    def test_sub_blocks(self):
        self.assertEqual(anthem.sub_blocks(b''), b'\x00')
        data = bytes(range(256)) * 3
        packed = anthem.sub_blocks(data)
        self.assertEqual(packed[0], 255)
        self.assertEqual(packed[-1], 0)
        self.assertEqual(len(packed), len(data) + 4 + 1)


@unittest.skipUnless(shutil.which('magick'), 'ImageMagick is not installed')
class ImageMagickAgrees(unittest.TestCase):
    def run_magick(self, *args):
        return subprocess.run(['magick', *args], check=True, capture_output=True, text=True).stdout

    def test_identify(self):
        out = self.run_magick('identify', '-format', '%W %H %T %s\n', GIF_PATH)
        lines = out.split()
        rows = [lines[i:i + 4] for i in range(0, len(lines), 4)]
        self.assertEqual(len(rows), len(anthem.MEETING))
        self.assertEqual([int(r[2]) for r in rows], [d for d, *_ in anthem.MEETING])
        self.assertTrue(all(r[:2] == ['320', '200'] for r in rows))

    def test_pixels_of_a_frame_before_and_after_ten_seconds(self):
        drawn = anthem.frames()
        with tempfile.TemporaryDirectory() as tmp:
            self.run_magick(GIF_PATH, '-coalesce', '+adjoin', '-depth', '8',
                            'rgb:' + os.path.join(tmp, 'f%d.rgb'))
            for i in (10, 11, 18):
                out = os.path.join(tmp, f'f{i}.rgb')
                with open(out, 'rb') as fh:
                    rgb = fh.read()
                want = b''.join(bytes(anthem.PALETTE[c]) for c in drawn[i][2].px)
                with self.subTest(frame=i):
                    self.assertEqual(len(rgb), len(want))
                    self.assertEqual(rgb, want)
                    lantern = bytes(anthem.PALETTE[anthem.LANTERN])
                    has = any(rgb[k:k + 3] == lantern for k in range(0, len(rgb), 3))
                    self.assertEqual(has, i >= 11)


if __name__ == '__main__':
    unittest.main()
