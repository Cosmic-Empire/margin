// Draws the Margin logo mark into PNG files (web and extension icons).
// No image library needed: writes RGBA PNGs directly with zlib.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(size, pixels) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    pixels.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Logo in a 64x64 viewBox: rule at x=22 (width 3), dot at (41, 32) r=8.
function draw(size, { background, foreground }) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size / 64;
  const set = (x, y, color) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    pixels[i] = color[0];
    pixels[i + 1] = color[1];
    pixels[i + 2] = color[2];
    pixels[i + 3] = color[3];
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (background) set(x, y, background);
      const px = (x + 0.5) / scale;
      const py = (y + 0.5) / scale;
      const inRule = px >= 20.5 && px <= 23.5 && py >= 10 && py <= 54;
      const dx = px - 41;
      const dy = py - 32;
      const inDot = dx * dx + dy * dy <= 8 * 8;
      if (inRule || inDot) set(x, y, foreground);
    }
  }
  return encodePng(size, pixels);
}

const BLACK = [0x0a, 0x0a, 0x0a, 255];
const WHITE = [0xfa, 0xfa, 0xfa, 255];

const outputs = [
  ['public/icon-192.png', 192, { background: WHITE, foreground: BLACK }],
  ['public/icon-512.png', 512, { background: WHITE, foreground: BLACK }],
  ['public/badge-72.png', 72, { background: null, foreground: WHITE }],
  ['extension/icons/icon16.png', 16, { background: WHITE, foreground: BLACK }],
  ['extension/icons/icon32.png', 32, { background: WHITE, foreground: BLACK }],
  ['extension/icons/icon48.png', 48, { background: WHITE, foreground: BLACK }],
  ['extension/icons/icon128.png', 128, { background: WHITE, foreground: BLACK }],
];

for (const [file, size, colors] of outputs) {
  const target = path.resolve(file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, draw(size, colors));
  console.log('wrote', file);
}
