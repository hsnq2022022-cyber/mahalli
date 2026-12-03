// Minimal PNG codec (pure TypeScript + fflate for zlib; no canvas, no native code, so it runs in the Supabase
// Edge runtime). decodePng only accepts what the bundled glyphs are: 8-bit RGBA, not interlaced. encodePng writes
// 8-bit RGB or RGBA with the 'Sub' filter on every row. fflate is imported through its browser entry point (no
// node:module / worker_threads code at load: Supabase Edge Functions have no Web Workers or Node multithreading).
import { unzlibSync, zlibSync } from 'npm:fflate@0.8.3/browser';

const SIG = [137, 80, 78, 71, 13, 10, 26, 10];

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(bytes: Uint8Array, crc = 0xffffffff): number {
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return crc;
}

export type Raster = { width: number; height: number; data: Uint8ClampedArray };   // RGBA, straight alpha

export function decodePng(png: Uint8Array): Raster {
  for (let i = 0; i < 8; i++) if (png[i] !== SIG[i]) throw new Error('png: bad signature');
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let pos = 8, width = 0, height = 0;
  const idat: Uint8Array[] = [];
  while (pos + 12 <= png.length) {
    const len = dv.getUint32(pos), type = String.fromCharCode(...png.subarray(pos + 4, pos + 8));
    const body = png.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = dv.getUint32(pos + 8); height = dv.getUint32(pos + 12);
      const [depth, ctype, , , interlace] = body.subarray(8, 13);
      if (depth !== 8 || ctype !== 6 || interlace !== 0) throw new Error('png: only 8-bit RGBA, non-interlaced');
    } else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (!width || !height || !idat.length) throw new Error('png: incomplete');
  const joined = new Uint8Array(idat.reduce((n, b) => n + b.length, 0));
  let o = 0; for (const b of idat) { joined.set(b, o); o += b.length; }
  const raw = unzlibSync(joined);
  const stride = width * 4, out = new Uint8ClampedArray(stride * height);
  if (raw.length !== (stride + 1) * height) throw new Error('png: bad data length');
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const row = y * stride, prev = row - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? out[row + x - 4] : 0, b = y ? out[prev + x] : 0, c = x >= 4 && y ? out[prev + x - 4] : 0;
      let v = src[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      else if (f !== 0) throw new Error('png: bad filter');
      out[row + x] = v & 0xff;
    }
  }
  return { width, height, data: out };
}

function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length), dv = new DataView(out.buffer);
  dv.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  dv.setUint32(8 + body.length, (crc32(out.subarray(4, 8 + body.length)) ^ 0xffffffff) >>> 0);
  return out;
}

// alpha=false drops the alpha channel (colour type 2): the stamp image is fully opaque.
export function encodePng(r: Raster, alpha = true): Uint8Array {
  const ch = alpha ? 4 : 3, stride = r.width * ch;
  const raw = new Uint8Array((stride + 1) * r.height);
  for (let y = 0; y < r.height; y++) {
    const o = y * (stride + 1);
    raw[o] = 1;   // Sub filter
    for (let x = 0; x < r.width; x++) {
      for (let k = 0; k < ch; k++) {
        const v = r.data[(y * r.width + x) * 4 + k];
        const left = x ? r.data[(y * r.width + x - 1) * 4 + k] : 0;
        raw[o + 1 + x * ch + k] = (v - left) & 0xff;
      }
    }
  }
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, r.width); dv.setUint32(4, r.height);
  ihdr.set([8, alpha ? 6 : 2, 0, 0, 0], 8);
  const parts = [new Uint8Array(SIG), chunk('IHDR', ihdr), chunk('IDAT', zlibSync(raw, { level: 9 })), chunk('IEND', new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let p = 0; for (const x of parts) { out.set(x, p); p += x.length; }
  return out;
}
