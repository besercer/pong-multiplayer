/**
 * Generates public/icon-192.png and public/icon-512.png
 * Procedural Pong brand icons — dark bg + cyan paddles + ball
 * Run: node scripts/generate-icons.mjs
 */
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(__dirname, "..", "public");

// CRC32 table for PNG chunk checksums
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeB = Buffer.from(type, "ascii");
  const crcB = Buffer.alloc(4);
  crcB.writeUInt32BE(crc32(Buffer.concat([typeB, data])));
  return Buffer.concat([len, typeB, data, crcB]);
}

function makePNG(size) {
  // PNG signature
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR: width, height, bit-depth=8, color-type=2 (RGB)
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;

  // Brand colors
  const BG = [13, 13, 26];    // #0d0d1a — dark background
  const AC = [0, 220, 255];   // #00dcff — neon cyan

  // Proportional layout
  const padW = Math.max(3, Math.round(size * 0.07));
  const padH = Math.round(size * 0.38);
  const padXL = Math.round(size * 0.18);
  const padXR = size - padXL - padW;
  const padY = Math.round((size - padH) / 2);
  const ballR = Math.max(3, Math.round(size * 0.065));
  const bx = Math.round(size / 2);
  const by = Math.round(size / 2);

  // Rounded corners for the whole icon
  const cornerR = Math.round(size * 0.15);

  const rows = [];
  for (let y = 0; y < size; y++) {
    rows.push(0); // PNG filter byte: None
    for (let x = 0; x < size; x++) {
      // Rounded corner mask (outside = transparent, but since no alpha we just use BG)
      const inCorner =
        (x < cornerR && y < cornerR && Math.hypot(x - cornerR, y - cornerR) > cornerR) ||
        (x > size - cornerR && y < cornerR && Math.hypot(x - (size - cornerR), y - cornerR) > cornerR) ||
        (x < cornerR && y > size - cornerR && Math.hypot(x - cornerR, y - (size - cornerR)) > cornerR) ||
        (x > size - cornerR && y > size - cornerR && Math.hypot(x - (size - cornerR), y - (size - cornerR)) > cornerR);

      const inLeft = x >= padXL && x < padXL + padW && y >= padY && y < padY + padH;
      const inRight = x >= padXR && x < padXR + padW && y >= padY && y < padY + padH;
      const inBall = Math.hypot(x - bx, y - by) <= ballR;

      const [r, g, b] = inCorner ? BG : (inLeft || inRight || inBall) ? AC : BG;
      rows.push(r, g, b);
    }
  }

  const raw = Buffer.from(rows);
  const compressed = deflateSync(raw, { level: 6 });

  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

writeFileSync(join(PUBLIC, "icon-192.png"), makePNG(192));
writeFileSync(join(PUBLIC, "icon-512.png"), makePNG(512));
console.log("Generated public/icon-192.png (192x192) and public/icon-512.png (512x512)");
