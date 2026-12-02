import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const GREEN = [14, 122, 69, 255];
const CREAM = [244, 241, 234, 255];
const GOLD = [232, 163, 23, 255];
const GOLD_DARK = [184, 122, 12, 255];
const DOOR = [10, 92, 52, 255];

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let i = 0; i < 8; i += 1) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size, draw) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = draw(x, y, size);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function shop(nx, ny) {
  if (nx > 0.2 && nx < 0.8 && ny > 0.46 && ny < 0.8) {
    if (nx > 0.43 && nx < 0.57 && ny > 0.56) return DOOR;
    if (ny < 0.58 && nx > 0.28 && nx < 0.4) return [255, 255, 255, 255];
    if (ny < 0.58 && nx > 0.6 && nx < 0.72) return [255, 255, 255, 255];
    return CREAM;
  }
  if (nx > 0.16 && nx < 0.84 && ny > 0.32 && ny < 0.48) {
    const stripe = Math.floor(((nx - 0.16) / 0.68) * 6);
    return stripe % 2 === 0 ? GOLD : GOLD_DARK;
  }
  if (nx > 0.46 && nx < 0.54 && ny > 0.18 && ny < 0.34) return CREAM;
  return GREEN;
}

function draw(maskable) {
  const scale = maskable ? 0.7 : 0.92;
  return (x, y, size) => {
    const nx = x / (size - 1);
    const ny = y / (size - 1);
    const ox = (nx - 0.5) / scale + 0.5;
    const oy = (ny - 0.5) / scale + 0.5;
    if (ox < 0 || ox > 1 || oy < 0 || oy > 1) return GREEN;
    return shop(ox, oy);
  };
}

const dir = path.join(process.cwd(), 'public', 'icons');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'icon-192.png'), png(192, draw(false)));
fs.writeFileSync(path.join(dir, 'icon-512.png'), png(512, draw(false)));
fs.writeFileSync(path.join(dir, 'icon-maskable-512.png'), png(512, draw(true)));
console.log('icons written');
