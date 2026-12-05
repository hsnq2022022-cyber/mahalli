// deno test supabase/functions/wallet-stamps/   (no permissions needed)
import { unzlibSync } from 'npm:fflate@0.8.3/browser';
import { GIFT_KEY, ICON_KEYS, ICONS, MAX_SLOTS, parseParams, RENDER_VERSION, type StampParams } from './params.ts';
import { columnsFor, dumbbell, glyph, HEIGHT, layout, renderStamps, slotStates, tiltOf, WIDTH } from './render.ts';
import { crc32, decodePng, encodePng } from './png.ts';
import { GLYPHS } from './glyphs.ts';
import { handle } from './handler.ts';
import { iconKeyOf, STAMP_MAX_SLOTS, STAMP_RENDER_VERSION, stampImage } from '../wallet/stamp_image.ts';

const eq = (a: unknown, b: unknown, msg = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};
const ok = (c: unknown, msg: string) => { if (!c) throw new Error(msg); };
// the raw query string (not encoded): what parseParams receives
const Q = (o: Record<string, string | number> = {}) =>
  Object.entries({ v: 1, i: '2615', r: 8, n: 3, bg: '0F52BA', fg: 'EEF5FB', ac: 'A6C5D7', d: 'l', ...o }).map(([k, v]) => `${k}=${v}`).join('&');
const CANON = 'v=1&i=2615&r=8&n=3&bg=0F52BA&fg=EEF5FB&ac=A6C5D7&d=l';
const P = (o: Partial<StampParams> = {}): StampParams =>
  ({ v: 1, icon: '2615', required: 8, balance: 3, bg: [15, 82, 186], fg: [238, 245, 251], ac: [166, 197, 215], rtl: false, ...o });
const px = (r: { data: Uint8ClampedArray }, x: number, y: number) => {
  const o = (Math.round(y) * WIDTH + Math.round(x)) * 4; return [r.data[o], r.data[o + 1], r.data[o + 2], r.data[o + 3]];
};
const centre = (n: number, i: number) => {
  const L = layout(n), c = i % L.cols, r = Math.floor(i / L.cols);
  return [L.x0 + c * (L.slot + L.gap) + L.slot / 2, L.y0 + r * (L.slot + L.gap) + L.slot / 2, L.slot] as const;
};
// a hash of one slot's pixels
const slotHash = (img: { data: Uint8ClampedArray }, n: number, i: number) => {
  const [cx, cy, s] = centre(n, i); let h = 0x811c9dc5;
  for (let y = Math.floor(cy - s / 2); y < cy + s / 2; y++) for (let x = Math.floor(cx - s / 2); x < cx + s / 2; x++) {
    const o = (y * WIDTH + x) * 4; for (let k = 0; k < 3; k++) h = Math.imul(h ^ img.data[o + k], 16777619);
  }
  return h >>> 0;
};

/* ---------- parameters ---------- */
Deno.test('params: a canonical URL is accepted', () => {
  eq(Q(), CANON);
  eq(parseParams(CANON), { v: 1, icon: '2615', required: 8, balance: 3, bg: [15, 82, 186], fg: [238, 245, 251], ac: [166, 197, 215], rtl: false });
  eq(parseParams(Q({ d: 'r' }))!.rtl, true, 'd=r is right-to-left');
});
Deno.test('params: every allowed icon is accepted, including dumbbell; 24 icons as on the website', () => {
  eq(ICONS.length, 24);
  for (const [, k] of ICONS) ok(parseParams(Q({ i: k })), `icon ${k} refused`);
  ok(ICON_KEYS.has('dumbbell') && ICON_KEYS.has(GIFT_KEY), 'dumbbell and gift must be allowed');
});
Deno.test('params: balance is clamped to the slot count; boundaries 0 and 20', () => {
  eq(parseParams(Q({ r: 8, n: 20 }))!.balance, 8);
  eq(parseParams(Q({ r: 8, n: 8 }))!.balance, 8);
  eq(parseParams(Q({ r: 8, n: 0 }))!.balance, 0);
  eq(parseParams(Q({ r: 1, n: 0 }))!.required, 1);
  eq(parseParams(Q({ r: MAX_SLOTS, n: MAX_SLOTS }))!.balance, 20);
});
Deno.test('params: malformed requests are refused', () => {
  const bad: Record<string, string | number>[] = [
    { r: 0 }, { r: 21 }, { r: 100 }, { r: -1 }, { r: '08' }, { r: '8.0' }, { r: '' }, { r: 'x' }, { r: '1e1' },
    { n: -1 }, { n: 21 }, { n: '03' }, { n: ' 3' },
    { v: 0 }, { v: RENDER_VERSION + 1 }, { v: '01' },
    { i: '☕' }, { i: 'DUMBBELL' }, { i: '2615 ' }, { i: '1f600' }, { i: '' }, { i: '<svg>' },
    { bg: '0f52ba' }, { bg: '#0F52BA' }, { bg: 'FFF' }, { bg: 'GGGGGG' }, { fg: '0F52BA0' }, { ac: '' },
    { d: '' }, { d: 'R' }, { d: 'rtl' }, { d: 'ltr' }, { d: 'x' }, { d: 'rl' },
  ];
  for (const o of bad) eq(parseParams(Q(o)), null, `accepted ${JSON.stringify(o)}`);
});
Deno.test('params: missing, extra, repeated or reordered parameters are refused (one URL per image)', () => {
  const bad = [
    '', '?' + CANON, CANON + '&', '&' + CANON, CANON + '#x',
    CANON.replace('&d=l', ''),                                  // missing d (the pre-direction format)
    CANON.replace('&ac=A6C5D7', ''),                            // missing ac
    CANON + '&code=M-ABCDEFGH', 'x=1&' + CANON,                 // unexpected parameter
    CANON + '&n=4', CANON.replace('&n=3', '&n=3&n=3'),          // repeated parameter
    'i=2615&v=1&r=8&n=3&bg=0F52BA&fg=EEF5FB&ac=A6C5D7&d=l',     // reordered
    'd=l&v=1&i=2615&r=8&n=3&bg=0F52BA&fg=EEF5FB&ac=A6C5D7',
    CANON.replace('bg=', 'BG='), CANON.replace('v=', 'V='),     // spelling
    CANON.replace('&r=8', '&r=8&'), CANON.replace('&', '&&'),   // empty segments
    CANON.replace('n=3', 'n'), CANON.replace('n=3', 'n=3=3'),
  ];
  for (const q of bad) eq(parseParams(q), null, `accepted ${JSON.stringify(q)}`);
});
Deno.test('params: percent-encoded or otherwise encoded variants are refused (no decoding)', () => {
  const bad = [
    CANON.replace('v=1', 'v=%31'), CANON.replace('i=2615', 'i=%32615'), CANON.replace('r=8', 'r=%38'),
    CANON.replace('n=3', 'n=%33'), CANON.replace('bg=0F52BA', 'bg=%30F52BA'), CANON.replace('d=l', 'd=%6C'),
    CANON.replace('d=l', 'd=%72'), CANON.replace('bg=', 'b%67='), CANON.replace('&i=', '%26i='),
    CANON.replace('&fg=', '&fg%3D'), CANON.replace('i=2615', 'i=dumbbell%00'), CANON.replace('n=3', 'n=+3'),
    CANON.replace('n=3', 'n=3+'), CANON.replace('d=l', 'd=l%20'), CANON.replace('i=2615', 'i=%E2%98%95'),
    CANON.replace('bg=0F52BA', 'bg=%230F52BA'), CANON.replace('i=2615', 'i=1F381'),
  ];
  for (const q of bad) eq(parseParams(q), null, `accepted ${JSON.stringify(q)}`);
  // the same check on what a real request delivers: URL keeps %XX as-is, so encoded copies never reach the renderer
  eq(new URL('https://x/f?' + CANON.replace('v=1', 'v=%31')).search.slice(1), CANON.replace('v=1', 'v=%31'));
});

/* ---------- glyphs ---------- */
Deno.test('glyphs: every emoji icon has its own bundled 64x64 RGBA glyph; nothing is substituted', () => {
  const keys = [...ICON_KEYS].filter((k) => k !== 'dumbbell');
  eq(Object.keys(GLYPHS).sort(), keys.sort(), 'bundled glyphs');
  const seen = new Set<string>();
  for (const k of keys) {
    const g = glyph(k);
    eq([g.width, g.height], [64, 64], k);
    let opaque = 0; for (let i = 3; i < g.data.length; i += 4) if (g.data[i] > 200) opaque++;
    ok(opaque > 300, `${k}: glyph looks empty (${opaque})`);
    const h = Array.from(g.data.subarray(0, 4096 * 4)).join(); ok(!seen.has(h), `${k}: duplicate glyph`); seen.add(h);
  }
  let threw = false; try { glyph('1f600'); } catch { threw = true; }
  ok(threw, 'unknown glyph must throw, not fall back');
});
Deno.test('dumbbell: drawn from the website SVG geometry, in the requested colour', () => {
  const d = dumbbell(48, [10, 20, 30]);
  const a = (x: number, y: number) => d.data[(y * 48 + x) * 4 + 3];
  ok(a(24, 24) > 250, 'bar centre filled');        // viewBox (12,12): the bar
  ok(a(24, 10) === 0, 'above the bar is empty');   // viewBox (12,5): nothing
  ok(a(12, 24) > 250, 'inner plate filled');       // viewBox (6,12): plate x 4.2-7.4
  ok(a(1, 24) === 0, 'left edge empty');           // viewBox (0.5,12): before x=1
  eq([d.data[24 * 48 * 4 + 24 * 4], d.data[24 * 48 * 4 + 24 * 4 + 1], d.data[24 * 48 * 4 + 24 * 4 + 2]], [10, 20, 30]);
});

/* ---------- grid ---------- */
Deno.test('grid: columns follow the website (1-4 one row, up to 8 -> 4, more -> 5) and every slot fits', () => {
  eq([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 20].map(columnsFor), [1, 2, 3, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5]);
  for (let n = 1; n <= MAX_SLOTS; n++) {
    const L = layout(n);
    ok(L.slot >= 40 && L.slot <= 120, `n=${n}: slot ${L.slot}`);
    ok(L.x0 >= 40 && L.y0 >= 40, `n=${n}: margin`);
    ok(L.x0 + L.cols * L.slot + (L.cols - 1) * L.gap <= WIDTH - 20, `n=${n}: too wide`);
    ok(L.y0 + L.rows * L.slot + (L.rows - 1) * L.gap <= HEIGHT - 40, `n=${n}: too tall`);
  }
});
Deno.test('slots: earned / unearned / reward slot at the boundaries', () => {
  const st = (r: number, b: number) => slotStates(r, b).map((s) => (s.gold ? 'G' : s.goal ? 'g' : s.filled ? 'x' : '.')).join('');
  eq(st(8, 0), '.......g');
  eq(st(8, 3), 'xxx....g');
  eq(st(8, 7), 'xxxxxxxg');
  eq(st(8, 8), 'xxxxxxxG');
  eq(st(1, 0), 'g'); eq(st(1, 1), 'G');
  eq(st(6, 2), 'xx...g'); eq(st(10, 4), 'xxxx.....g'); eq(st(12, 11), 'xxxxxxxxxxxg');
  eq(slotStates(25, 3).length, 20, 'never more than 20 slots');
  eq(slotStates(8, 3).map((s) => s.tilt), [4, -4, 3, -5, 2, -6, 1, -7], 'same tilt as the website');
  eq([0, 1, 2].map(tiltOf), [4, -4, 3]);
});

/* ---------- pixels ---------- */
Deno.test('render: 1032x336, fully opaque, background = card colour', () => {
  const img = renderStamps(P({ bg: [0x6b, 0x3f, 0x26] }));
  eq([img.width, img.height, img.data.length], [WIDTH, HEIGHT, WIDTH * HEIGHT * 4]);
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] !== 255) throw new Error('not opaque');
  eq(px(img, 2, 2), [0x6b, 0x3f, 0x26, 255]); eq(px(img, WIDTH - 3, HEIGHT - 3), [0x6b, 0x3f, 0x26, 255]);
});
Deno.test('render: earned slots use the accent, unearned are darker than the card, reward slot shows the gift', () => {
  const p = P({ required: 8, balance: 3, icon: 'dumbbell' }), img = renderStamps(p);
  const [ex, ey, s] = centre(8, 0), [ux, uy] = centre(8, 4), [gx, gy] = centre(8, 7);
  const rim = px(img, ex - s * 0.3, ey + s * 0.05);   // inside the stamp, away from icon and ring
  ok(Math.abs(rim[0] - 166) < 40 && Math.abs(rim[2] - 215) < 40, `earned slot not accent: ${rim}`);
  const well = px(img, ux - s * 0.3, uy + s * 0.1);
  ok(well[0] < 15 && well[1] < 82 && well[2] < 186, `unearned slot not darker: ${well}`);
  const gift = px(img, gx, gy);
  ok(Math.abs(gift[0] - gift[2]) > 60, `reward slot centre should be the (red/yellow) gift: ${gift}`);
  // earned dumbbell is drawn in the card colour, like .stamp.f .si .ico-e { color: var(--bg) }
  const c = px(img, ex, ey); ok(c[2] > c[0] + 80, `dumbbell on earned stamp should be bg-blue: ${c}`);
});
Deno.test('render: every icon produces its own picture; nothing is blank', () => {
  const hashes = new Map<number, string>();
  for (const [, k] of ICONS) {
    const img = renderStamps(P({ icon: k, required: 2, balance: 1 }));
    const h = slotHash(img, 2, 0);
    ok(!hashes.has(h), `${k} renders like ${hashes.get(h)}`); hashes.set(h, k);
  }
  eq(hashes.size, 24);
});
Deno.test('render: the balance changes the picture; the same input gives the same bytes', () => {
  const a = encodePng(renderStamps(P({ balance: 3 })), false), b = encodePng(renderStamps(P({ balance: 3 })), false);
  const c = encodePng(renderStamps(P({ balance: 4 })), false);
  eq(crc32(a), crc32(b), 'deterministic'); ok(crc32(a) !== crc32(c), 'balance not visible');
  const d = encodePng(renderStamps(P({ ac: [200, 30, 30] })), false); ok(crc32(a) !== crc32(d), 'accent not visible');
  const e = encodePng(renderStamps(P({ fg: [0, 0, 0] })), false); ok(crc32(a) !== crc32(e), 'fg (tick badge) not visible');
});

/* ---------- PNG ---------- */
Deno.test('png: valid signature, IHDR, CRCs; RGB output decodes to the same pixels', () => {
  const img = renderStamps(P()), png = encodePng(img, false), dv = new DataView(png.buffer);
  eq(Array.from(png.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  eq([dv.getUint32(16), dv.getUint32(20), png[24], png[25], png[28]], [WIDTH, HEIGHT, 8, 2, 0]);
  let pos = 8; const types: string[] = []; const idat: Uint8Array[] = [];
  while (pos < png.length) {
    const len = dv.getUint32(pos), type = String.fromCharCode(...png.subarray(pos + 4, pos + 8));
    eq(dv.getUint32(pos + 8 + len), (crc32(png.subarray(pos + 4, pos + 8 + len)) ^ 0xffffffff) >>> 0, `${type} crc`);
    types.push(type); if (type === 'IDAT') idat.push(png.subarray(pos + 8, pos + 8 + len)); pos += 12 + len;
  }
  eq(types, ['IHDR', 'IDAT', 'IEND']);
  const raw = unzlibSync(idat[0]), stride = WIDTH * 3;
  eq(raw.length, (stride + 1) * HEIGHT);
  const row = new Uint8Array(stride), y = 150;   // undo the Sub filter of one row and compare
  for (let x = 0; x < stride; x++) row[x] = (raw[y * (stride + 1) + 1 + x] + (x >= 3 ? row[x - 3] : 0)) & 0xff;
  for (let x = 0; x < WIDTH; x++) for (let k = 0; k < 3; k++) if (row[x * 3 + k] !== img.data[(y * WIDTH + x) * 4 + k]) throw new Error(`pixel ${x},${y}`);
  ok(png.length < 200_000, `png too large: ${png.length}`);
});
Deno.test('png: RGBA round trip through decodePng', () => {
  const d = dumbbell(30, [1, 2, 3]), back = decodePng(encodePng(d, true));
  eq([back.width, back.height], [30, 30]); eq(Array.from(back.data), Array.from(d.data));
});

/* ---------- HTTP ---------- */
const URL0 = 'https://x.supabase.co/functions/v1/wallet-stamps?' + CANON;
Deno.test('http: 200 image/png with long immutable cache; HEAD has no body', async () => {
  const r = handle(new Request(URL0)), body = new Uint8Array(await r.arrayBuffer());
  eq(r.status, 200); eq(r.headers.get('content-type'), 'image/png');
  eq(r.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  eq(r.headers.get('x-content-type-options'), 'nosniff');
  eq(Number(r.headers.get('content-length')), body.length);
  const h = handle(new Request(URL0, { method: 'HEAD' }));
  eq(h.status, 200); eq((await h.arrayBuffer()).byteLength, 0);
  const again = new Uint8Array(await handle(new Request(URL0)).arrayBuffer());
  eq(crc32(again), crc32(body), 'cached copy identical');
});
Deno.test('http: other methods 405, malformed 400 (not cached)', async () => {
  const p = handle(new Request(URL0, { method: 'POST', body: '{}' })); eq(p.status, 405); await p.body?.cancel();
  for (const u of ['?', '?' + Q({ r: 21 }), '?' + Q({ i: 'x' }), '?' + CANON + '&cid=123', '?' + CANON.replace('v=1', 'v=%31'),
    '?' + CANON.replace('n=3', 'n=%33'), '?i=2615&v=1&r=8&n=3&bg=0F52BA&fg=EEF5FB&ac=A6C5D7&d=l', '?' + CANON + '&n=3',
    '?' + CANON.replace('&d=l', '')]) {
    const r = handle(new Request('https://x/functions/v1/wallet-stamps' + u));
    eq(r.status, 400, u); eq(r.headers.get('cache-control'), 'no-store'); await r.body?.cancel();
  }
});

/* ---------- contract with the wallet function (stamp_image.ts builds the URLs this function accepts) ---------- */
Deno.test('contract: same version, slot limit and icon table; every URL the pass builds is accepted', () => {
  eq([STAMP_RENDER_VERSION, STAMP_MAX_SLOTS], [RENDER_VERSION, MAX_SLOTS]);
  for (const [e, k] of ICONS) eq(iconKeyOf(e), k, e);
  for (const lang of ['ar', 'en', undefined]) for (const [e] of ICONS) for (const r of [1, 6, 8, 10, 12, 20]) for (const n of [0, r - 1, r, r + 5]) {
    const img = stampImage('https://x/functions/v1/wallet-stamps', { type: 'stamps', required: r },
      { shape: 'stamps', emoji: e, bg: '#0f52ba', fg: '#eef5fb', accent: '#A6C5D7' }, n, lang)!;
    const p = parseParams(new URL(img.uri).search.slice(1));
    ok(p && p.required === r && p.balance === Math.min(Math.max(n, 0), r) && p.rtl === (lang === 'ar'), `${img.uri} refused or changed`);
  }
});

/* ---------- direction (Arabic right-to-left like the website's dir="rtl") ---------- */
// centre of slot i in the picture for the given direction
const centreDir = (n: number, i: number, rtl: boolean) => {
  const L = layout(n), c = rtl ? L.cols - 1 - (i % L.cols) : i % L.cols, r = Math.floor(i / L.cols);
  return [L.x0 + c * (L.slot + L.gap) + L.slot / 2, L.y0 + r * (L.slot + L.gap) + L.slot / 2, L.slot] as const;
};
// a point on the tick badge of earned slot i (stamp frame -> picture, with the slot's tilt): 5px above the badge
// centre, on the plain disc (the centre itself is crossed by the ✓ stroke, drawn in the card colour)
const badgeAt = (n: number, i: number, rtl: boolean) => {
  const [cx, cy, s] = centreDir(n, i, rtl), k = s / 50, R = s / 2;
  const lx = (rtl ? -1 : 1) * (R - 5.5 * k), ly = -R + 5.5 * k - 5 * k, a = tiltOf(i) * Math.PI / 180;
  return [cx + lx * Math.cos(a) - ly * Math.sin(a), cy + lx * Math.sin(a) + ly * Math.cos(a)] as const;
};
const near = (a: number[], b: readonly number[], tol = 24) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol && Math.abs(a[2] - b[2]) <= tol;
const FG = [238, 245, 251] as const;

Deno.test('rtl: first stamp top-right, grid fills right-to-left, reward slot last in reading order (bottom-left)', () => {
  const img = renderStamps(P({ required: 8, balance: 3, icon: 'dumbbell', rtl: true }));
  const L = layout(8);
  eq(centreDir(8, 0, true)[0], L.x0 + 3 * (L.slot + L.gap) + L.slot / 2, 'slot 0 is the right-most column');
  const rim = (i: number) => { const [x, y, s] = centreDir(8, i, true); return px(img, x - s * 0.3, y + s * 0.05); };
  for (const i of [0, 1, 2]) ok(Math.abs(rim(i)[0] - 166) < 40 && Math.abs(rim(i)[2] - 215) < 40, `earned slot ${i}: ${rim(i)}`);
  for (const i of [3, 4, 5, 6]) { const w = rim(i); ok(w[0] < 15 && w[2] < 186, `unearned slot ${i}: ${w}`); }
  const [gx, gy] = centreDir(8, 7, true); const gift = px(img, gx, gy);
  ok(gx < WIDTH / 2 && Math.abs(gift[0] - gift[2]) > 60, `reward slot must be bottom-left with the gift: ${gift}`);
  // the top-left slot is unearned slot 3 in RTL (it is earned slot 0 in LTR)
  const [tlx, tly, s] = centre(8, 0); const tl = px(img, tlx - s * 0.3, tly + s * 0.1);
  ok(tl[0] < 15 && tl[2] < 186, `top-left should be an unearned slot in RTL: ${tl}`);
});
Deno.test('rtl: a short last row starts on the right, as CSS grid does in dir="rtl"', () => {
  const L = layout(6);   // 4 columns: row 2 holds slots 4 and 5
  eq([centreDir(6, 4, true)[0], centreDir(6, 5, true)[0]], [L.x0 + 3 * (L.slot + L.gap) + L.slot / 2, L.x0 + 2 * (L.slot + L.gap) + L.slot / 2]);
  const img = renderStamps(P({ required: 6, balance: 2, rtl: true }));
  const [gx, gy] = centreDir(6, 5, true), gift = px(img, gx, gy);
  ok(Math.abs(gift[0] - gift[2]) > 60, `reward slot (6th) at row 2, second from the right: ${gift}`);
  const [ex, ey, s] = centre(6, 4); eq(px(img, ex, ey).slice(0, 3), [15, 82, 186], 'row 2, left side is empty card background');
  void s; void ey;
});
Deno.test('rtl: the tick badge sits at the stamp\'s top-left (top-right in LTR)', () => {
  for (const rtl of [true, false]) {
    const img = renderStamps(P({ required: 8, balance: 3, rtl }));
    for (const i of [0, 1, 2]) {
      const [bx, by] = badgeAt(8, i, rtl), [mx, my] = badgeAt(8, i, !rtl);
      ok(near(px(img, bx, by), FG), `${rtl ? 'rtl' : 'ltr'} slot ${i}: badge missing at its corner ${px(img, bx, by)}`);
      ok(!near(px(img, mx, my), FG, 10), `${rtl ? 'rtl' : 'ltr'} slot ${i}: badge at the mirrored corner too`);
    }
  }
});
Deno.test('rtl: same content as LTR, only positions differ; icons are not mirrored', () => {
  const l = renderStamps(P({ required: 4, balance: 1, icon: '1f697', rtl: false })), r = renderStamps(P({ required: 4, balance: 1, icon: '1f697', rtl: true }));
  ok(crc32(encodePng(l, false)) !== crc32(encodePng(r, false)), 'rtl must differ from ltr');
  // the unearned 2nd slot holds the same (unmirrored) car in both directions: same pixels around its centre
  const [lx, ly] = centreDir(4, 1, false), [rx, ry] = centreDir(4, 1, true);
  for (let dy = -8; dy <= 8; dy += 4) for (let dx = -10; dx <= 10; dx += 5) eq(px(r, rx + dx, ry + dy), px(l, lx + dx, ly + dy), `car pixel ${dx},${dy}`);
});
Deno.test('http: d=l and d=r give different images; d=l is the plain left-to-right rendering', async () => {
  const get = async (q: string) => new Uint8Array(await handle(new Request('https://x/f?' + q)).arrayBuffer());
  const l = await get(CANON), r = await get(CANON.replace('d=l', 'd=r'));
  eq(crc32(l), crc32(encodePng(renderStamps(P()), false)), 'd=l = LTR renderer output');
  eq(crc32(r), crc32(encodePng(renderStamps(P({ rtl: true })), false)), 'd=r = RTL renderer output');
  ok(crc32(l) !== crc32(r), 'directions differ');
});

Deno.test('v2: on a pure black card every empty slot is visible over its full height, with a 40 px safe margin', () => {
  const p = P({ required: 8, balance: 0, bg: [0, 0, 0], fg: [0, 255, 0], ac: [255, 255, 0], rtl: true }), img = renderStamps(p);
  const L = layout(8);
  ok(L.y0 >= 40 && L.y0 + 2 * L.slot + L.gap <= HEIGHT - 40, 'margin');
  for (let i = 0; i < 7; i++) {   // the 8th is the reward slot
    const [cx, cy, s] = centreDir(8, i, true);
    for (const [dx, dy] of [[0, -s / 2 + 1], [0, s / 2 - 1], [-s / 2 + 1, 0], [s / 2 - 1, 0]]) {   // top, bottom, sides of the outline
      const c = px(img, cx + dx, cy + dy);
      ok(Math.max(...c.slice(0, 3)) >= 50, `slot ${i} outline at ${dx},${dy} invisible: ${c}`);
    }
    const well = px(img, cx - s * 0.3, cy - s * 0.2);
    ok(well[0] >= 12 && well[0] <= 60, `slot ${i}: well should be lifted on black: ${well}`);
  }
  const rowsWithInk = [...Array(HEIGHT).keys()].filter((y) => [...Array(WIDTH).keys()].some((x) => Math.max(...px(img, x, y).slice(0, 3)) > 20));
  ok(rowsWithInk[0] >= 30 && rowsWithInk[rowsWithInk.length - 1] <= HEIGHT - 30, `ink outside the safe area: ${rowsWithInk[0]}..${rowsWithInk.at(-1)}`);
});
