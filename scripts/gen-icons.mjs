import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PAPER = [0xfb, 0xf6, 0xee, 0xff]; // #FBF6EE
const TEAL = [0x0f, 0x6e, 0x66, 0xff]; // #0F6E66
const AMBER = [0xe9, 0xa2, 0x3b, 0xff]; // #E9A23B

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundedRect(px, py, x, y, w, h, r) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const dx = Math.max(0, Math.abs(px - cx) - (w / 2 - r));
  const dy = Math.max(0, Math.abs(py - cy) - (h / 2 - r));
  return Math.hypot(dx, dy) <= r;
}

/**
 * Concept B — Circle + 3 Voice Bars
 * Thick teal/amber Study Circle ring enclosing 3 pill-shaped audio bars (center amber tallest).
 */
function renderConceptB(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const bg = maskable ? TEAL : PAPER;
  const ringMain = maskable ? PAPER : TEAL;
  const cornerR = maskable ? 0 : 11;
  const scale = 48 / size;

  const ringR = maskable ? 15.2 : 16.8;
  const ringHalfW = maskable ? 2.0 : 2.15;

  // Bars scaled slightly down for maskable safe zone
  const barScale = maskable ? 0.91 : 1;
  const bar = (x, y, w, h) => [
    24 + (x - 24) * barScale,
    24 + (y - 24) * barScale,
    w * barScale,
    h * barScale,
  ];
  const barL = bar(14.5, 20, 4.4, 9.5);
  const barC = bar(21.8, 14, 4.4, 20.5);
  const barR = bar(29.1, 18.5, 4.4, 12.5);

  const sample = (ux, uy) => {
    if (cornerR > 0 && !inRoundedRect(ux, uy, 0, 0, 48, 48, cornerR)) {
      return [0, 0, 0, 0];
    }

    let col = [...bg];
    const dx = ux - 24;
    const dy = uy - 24;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx); // top is -PI/2, right is 0

    // Open ring with clean gaps around the top-right amber arc
    if (Math.abs(dist - ringR) <= ringHalfW) {
      const inAmber = angle >= -Math.PI / 2 + 0.25 && angle <= -0.10;
      const inGapTop = angle > -Math.PI / 2 && angle < -Math.PI / 2 + 0.25;
      const inGapRight = angle > -0.10 && angle < 0.28;
      if (inAmber) {
        col = [...AMBER];
      } else if (!inGapTop && !inGapRight) {
        col = [...ringMain];
      }
    }

    // 3 pill-shaped audio bars
    if (inRoundedRect(ux, uy, barL[0], barL[1], barL[2], barL[3], barL[2] / 2)) {
      col = [...ringMain];
    } else if (inRoundedRect(ux, uy, barC[0], barC[1], barC[2], barC[3], barC[2] / 2)) {
      col = [...AMBER];
    } else if (inRoundedRect(ux, uy, barR[0], barR[1], barR[2], barR[3], barR[2] / 2)) {
      col = [...ringMain];
    }

    return col;
  };

  const offsets = [1 / 6, 0.5, 5 / 6];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const oy of offsets) {
        for (const ox of offsets) {
          const [sr, sg, sb, sa] = sample((x + ox) * scale, (y + oy) * scale);
          r += sr;
          g += sg;
          b += sb;
          a += sa;
        }
      }
      const off = (y * size + x) * 4;
      rgba[off] = Math.round(r / 9);
      rgba[off + 1] = Math.round(g / 9);
      rgba[off + 2] = Math.round(b / 9);
      rgba[off + 3] = Math.round(a / 9);
    }
  }

  return encodePng(size, size, rgba);
}

const outDir = path.resolve(process.cwd(), 'client/public/icons');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderConceptB(180, false));
fs.writeFileSync(path.join(outDir, 'icon-192.png'), renderConceptB(192, false));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), renderConceptB(512, false));
fs.writeFileSync(path.join(outDir, 'icon-maskable-512.png'), renderConceptB(512, true));
console.log('Generated Concept B PNG icons in', outDir);
