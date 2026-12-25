import { useMemo } from 'react';

/**
 * Pure-SVG, zero-tracking, zero-dependency QR Code generator (ISO/IEC 18004).
 * Supports byte-mode payloads up to 78 bytes (Versions 1–4, ECC Level L/M).
 * Uses strictly Study Circle semantic tokens (`ink` on `surface`) with zero external API calls.
 */

// GF(256) tables with primitive polynomial 0x11d (285)
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x = x << 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a]! + LOG[b]!]!;
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let g = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(g.length + 1);
    const root = EXP[i]!;
    for (let j = 0; j < g.length; j++) {
      next[j] = (next[j] ?? 0) ^ (g[j] ?? 0);
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(g[j] ?? 0, root);
    }
    g = next;
  }
  return g;
}

function rsEncode(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const factor = res[i]!;
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] = (res[i + j] ?? 0) ^ gfMul(gen[j] ?? 0, factor);
      }
    }
  }
  return res.slice(data.length);
}

interface VersionSpec {
  version: number;
  size: number;
  dataBytes: number;
  ecBytes: number;
  align: number[];
}

// Single-block ECC Level L specs for Versions 1–4 (sufficient for join URLs up to 78 bytes).
const VERSIONS: VersionSpec[] = [
  { version: 1, size: 21, dataBytes: 19, ecBytes: 7, align: [] },
  { version: 2, size: 25, dataBytes: 34, ecBytes: 10, align: [6, 18] },
  { version: 3, size: 29, dataBytes: 55, ecBytes: 15, align: [6, 22] },
  { version: 4, size: 33, dataBytes: 80, ecBytes: 20, align: [6, 26] },
];

function encodeByteMode(text: string): { spec: VersionSpec; codewords: Uint8Array } {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSIONS.find((v) => bytes.length + 2 <= v.dataBytes) ?? VERSIONS[VERSIONS.length - 1]!;
  const maxBytes = spec.dataBytes - 2;
  const payload = bytes.slice(0, maxBytes);

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  // Mode indicator 0100 (byte mode), 8-bit length (valid for Versions 1–9)
  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);

  const totalDataBits = spec.dataBytes * 8;
  const terminator = Math.min(4, totalDataBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(spec.dataBytes);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b]!;
    data[i] = byte;
  }

  const pads = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < spec.dataBytes; i++, p++) {
    data[i] = pads[p % 2]!;
  }

  const ec = rsEncode(data, spec.ecBytes);
  const codewords = new Uint8Array(data.length + ec.length);
  codewords.set(data);
  codewords.set(ec, data.length);
  return { spec, codewords };
}

function buildMatrix(text: string): { size: number; modules: boolean[][] } {
  const { spec, codewords } = encodeByteMode(text);
  const n = spec.size;
  const modules: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const reserved: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setModule = (r: number, c: number, val: boolean, reserve = true) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    modules[r]![c] = val;
    if (reserve) reserved[r]![c] = true;
  };

  const placeFinder = (row: number, col: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setModule(r, c, inOuter && (onBorder || inCenter), true);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Alignment patterns
  if (spec.align.length >= 2) {
    const r = spec.align[1]!;
    const c = spec.align[1]!;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const onEdge = Math.abs(dr) === 2 || Math.abs(dc) === 2;
        const center = dr === 0 && dc === 0;
        setModule(r + dr, c + dc, onEdge || center, true);
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setModule(6, i, i % 2 === 0, true);
    setModule(i, 6, i % 2 === 0, true);
  }

  // Dark module
  setModule(n - 8, 8, true, true);

  // Reserve format info areas
  for (let i = 0; i < 9; i++) {
    if (!reserved[8]![i]) setModule(8, i, false, true);
    if (!reserved[i]![8]) setModule(i, 8, false, true);
  }
  for (let i = 0; i < 8; i++) {
    if (!reserved[8]![n - 1 - i]) setModule(8, n - 1 - i, false, true);
    if (!reserved[n - 1 - i]![8]) setModule(n - 1 - i, 8, false, true);
  }

  // Place data bits (mask 0: (r + c) % 2 === 0)
  const bitStream: boolean[] = [];
  for (const byte of codewords) {
    for (let b = 7; b >= 0; b--) bitStream.push(((byte >> b) & 1) === 1);
  }

  let bitIdx = 0;
  let upward = true;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = right + dc;
        if (c < 0 || reserved[r]![c]) continue;
        const raw = bitIdx < bitStream.length ? bitStream[bitIdx++]! : false;
        const masked = (r + c) % 2 === 0 ? !raw : raw;
        modules[r]![c] = masked;
      }
    }
    upward = !upward;
  }

  // Precomputed BCH format info for ECC Level L (01) + Mask 0 (000) -> 0x77c4
  const formatBits = 0x77c4;
  const fBit = (i: number) => ((formatBits >> i) & 1) === 1;

  for (let i = 0; i <= 5; i++) setModule(8, i, fBit(14 - i), true);
  setModule(8, 7, fBit(8), true);
  setModule(8, 8, fBit(7), true);
  setModule(7, 8, fBit(6), true);
  for (let i = 0; i <= 5; i++) setModule(5 - i, 8, fBit(5 - i), true);

  for (let i = 0; i <= 6; i++) setModule(n - 1 - i, 8, fBit(14 - i), true);
  for (let i = 0; i <= 7; i++) setModule(8, n - 8 + i, fBit(7 - i), true);

  return { size: n, modules };
}

interface QrCodeProps {
  value: string;
  label: string;
  size?: number;
}

export function QrCode({ value, label, size = 168 }: QrCodeProps) {
  const { size: n, modules } = useMemo(() => buildMatrix(value), [value]);
  const quiet = 4;
  const viewSize = n + quiet * 2;

  return (
    <div className="inline-flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface p-3">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        role="img"
        aria-label={label}
        shapeRendering="crispEdges"
        className="rounded-lg bg-surface text-ink"
      >
        <rect x="0" y="0" width={viewSize} height={viewSize} className="fill-surface" />
        {modules.map((row, r) =>
          row.map((dark, c) =>
            dark ? (
              <rect
                key={`${r}-${c}`}
                x={c + quiet}
                y={r + quiet}
                width={1}
                height={1}
                className="fill-ink"
              />
            ) : null,
          ),
        )}
      </svg>
      <p className="max-w-[180px] truncate text-center font-mono text-[10px] text-ink-muted">
        {value}
      </p>
    </div>
  );
}
