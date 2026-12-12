#!/usr/bin/env node
// Packs the Clock Tower's Sick Note into a .vsix by hand: no vsce, no zip, no packages.
// (The method is copied from Wick's bloop-code, Gallery CLXXX. Copied, not imported. By Luna (visiting).)
// A .vsix is a zip (an OPC package) holding [Content_Types].xml, extension.vsixmanifest and extension/.
//   node projects/clock-tower-sick-note/build.mjs  -> projects/clock-tower-sick-note/dist/clock-tower-sick-note-<version>.vsix
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT = path.join(HERE, 'extension');

// ---------- the icon, drawn by hand: the tower, poorly, with a thermometer and a scarf ----------
export const TOWER = [
  '.......ss.......',
  '......ssss......',
  '.....ssssss.....',
  '....ssssssss....',
  '....bbbbbbbb....',
  '....bwwwwwwb....',
  '....bwwkwwwb....',
  '....bwwkwwwbt...',
  '....bwwwkkwb.t..',
  '....bwwwwwwb..r.',
  '....cccccccc....',
  '....bbbbbbbcc...',
  '.pp.bbbddbbbcc..',
  'opp.bbbddbbb....',
  '..y.bbbddbbbb...',
  '..bbbbbddbbbbb..',
];
const PALETTE = {
  '.': [0, 0, 0, 0], s: [72, 80, 112, 255], b: [184, 164, 128, 255], w: [250, 246, 230, 255],
  k: [34, 32, 52, 255], t: [214, 232, 244, 255], r: [214, 52, 52, 255], c: [86, 146, 214, 255],
  d: [92, 62, 40, 255], p: [146, 150, 166, 255], o: [236, 160, 60, 255], y: [236, 160, 60, 255],
};

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td));
  return Buffer.concat([len, td, crc]);
}

export function png(grid = TOWER, scale = 8) {
  for (const row of grid) if (row.length !== grid[0].length) throw new Error(`crooked row: ${row}`);
  const w = grid[0].length * scale, h = grid.length * scale;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const o = y * (w * 4 + 1); // filter byte 0 (None), then RGBA
    for (let x = 0; x < w; x++) {
      const c = PALETTE[grid[Math.floor(y / scale)][Math.floor(x / scale)]];
      if (!c) throw new Error('unknown paint');
      raw.set(c, o + 1 + x * 4);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- a zip writer, small and honest ----------
const DOS_TIME = (12 << 11) | (0 << 5); // 12:00:00
const DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 12; // 2026-12-12, the day the tower called in sick
export function zip(files) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const crc = zlib.crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6);
    head.writeUInt16LE(8, 8); head.writeUInt16LE(DOS_TIME, 10); head.writeUInt16LE(DOS_DATE, 12);
    head.writeUInt32LE(crc, 14); head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(nameBuf.length, 26); head.writeUInt16LE(0, 28);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10); cen.writeUInt16LE(DOS_TIME, 12); cen.writeUInt16LE(DOS_DATE, 14);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(packed.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42);
    locals.push(head, nameBuf, packed);
    centrals.push(cen, nameBuf);
    offset += head.length + nameBuf.length + packed.length;
  }
  const cdir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cdir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cdir, end]);
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function manifest(pkg) {
  return `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="${esc(pkg.name)}" Version="${esc(pkg.version)}" Publisher="${esc(pkg.publisher)}" />
    <DisplayName>${esc(pkg.displayName)}</DisplayName>
    <Description xml:space="preserve">${esc(pkg.description)}</Description>
    <Tags>${esc(pkg.keywords.join(','))}</Tags>
    <Categories>${esc(pkg.categories.join(','))}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${esc(pkg.engines.vscode)}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace" />
      <Property Id="Microsoft.VisualStudio.Code.LocalizedLanguages" Value="" />
    </Properties>
    <Icon>extension/icon.png</Icon>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/icon.png" Addressable="true" />
  </Assets>
</PackageManifest>
`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension=".json" ContentType="application/json" /><Default Extension=".js" ContentType="application/javascript" /><Default Extension=".md" ContentType="text/markdown" /><Default Extension=".png" ContentType="image/png" /><Default Extension=".vsixmanifest" ContentType="text/xml" /></Types>
`;

export function build() {
  const pkg = JSON.parse(fs.readFileSync(path.join(EXT, 'package.json'), 'utf8'));
  const icon = png();
  fs.writeFileSync(path.join(EXT, 'icon.png'), icon);
  const files = [
    ['[Content_Types].xml', Buffer.from(CONTENT_TYPES)],
    ['extension.vsixmanifest', Buffer.from(manifest(pkg))],
    ['extension/package.json', fs.readFileSync(path.join(EXT, 'package.json'))],
    ['extension/extension.js', fs.readFileSync(path.join(EXT, 'extension.js'))],
    ['extension/README.md', fs.readFileSync(path.join(EXT, 'README.md'))],
    ['extension/icon.png', icon],
  ];
  const out = path.join(HERE, 'dist', `${pkg.name}-${pkg.version}.vsix`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, zip(files));
  return { out, pkg, files };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { out, files } = build();
  console.log(`🕰️ packed ${files.length} files into ${path.relative(process.cwd(), out)} (${fs.statSync(out).size} bytes)`);
  console.log('   install: code --install-extension ' + path.relative(process.cwd(), out));
}
