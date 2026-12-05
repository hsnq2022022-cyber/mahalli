// Draws the loyalty card's stamp grid as an image, following the website's card (site/app.js passHTML stampsGrid and
// the .stamp rules in site/styles.css) as closely as a static picture allows:
//   - slots = min(required, 20); columns 1-4 -> one row, up to 8 -> 4 columns, more -> 5 columns
//   - earned slot: accent "rubber stamp" (radial gradient, inner dashed ring, shadow, tick badge), tilted by the
//     same deterministic angle as the website ((i*37+11) % 15 - 7 degrees), merchant icon on top
//   - unearned slot: a darker pressed-in well with the icon faded and grey
//   - last slot = the reward: 🎁 in an accent ring, gold once earned
// Not reproduced: animations (pop, glow pulse) and the card's decorative corner light.
// Direction follows the shop's language like the website's dir="rtl"/"ltr": right-to-left (d=r) fills from the
// top-right and puts the tick badge at the stamp's top-left (CSS inset-inline-end); left-to-right is the mirror image.
// Only positions are mirrored; icons, the tick glyph and the tilt are drawn the same way, as on the website.
// Background = the card colour (opaque), so the image blends into a pass whose class colour is the same bg.
// Version 2 (Dec 2026): a 40 px safe margin on every side, and every unearned slot gets an outline in the card's text
// colour (fg), so empty slots stay visible on very dark cards: on pure black the website's "pressed-in" darkening has
// nothing to darken, and only the slot's bottom highlight showed, which looked like a clipped top row.
import { decodePng, type Raster } from './png.ts';
import { GIFT_KEY, MAX_SLOTS, type Rgb, type StampParams } from './params.ts';
import { GLYPHS } from './glyphs.ts';

export const WIDTH = 1032, HEIGHT = 336;   // 3.1:1, the hero image size Google recommends for passes (UNVERIFIED on device)
export const PAD = 40;   // safe margin on every side (>= 20 dp at Google's 2x hero density)
const MAX_SLOT = 120, GAP = 0.2;   // gap 10px for a 50px stamp on the website
const EM = 18 / 50, GLYPH_EM = 1.17;          // website: 18px icon in a 50px stamp; a colour emoji is ~1.17em tall

export const columnsFor = (n: number) => (n <= 4 ? n : n <= 8 ? 4 : 5);
export const tiltOf = (i: number) => ((i * 37 + 11) % 15) - 7;

export type Slot = { filled: boolean; goal: boolean; gold: boolean; tilt: number };
export function slotStates(required: number, balance: number): Slot[] {
  const n = Math.min(required, MAX_SLOTS), out: Slot[] = [];
  for (let i = 0; i < n; i++) {
    const filled = i < balance, last = i === n - 1;
    out.push({ filled, goal: last && !filled, gold: last && filled, tilt: tiltOf(i) });
  }
  return out;
}

export function layout(n: number) {
  const cols = columnsFor(n), rows = Math.ceil(n / cols);
  const slot = Math.floor(Math.min(MAX_SLOT,
    (HEIGHT - 2 * PAD) / (rows + GAP * (rows - 1)),
    (WIDTH - 2 * PAD) / (cols + GAP * (cols - 1))));
  const gap = Math.round(slot * GAP);
  const x0 = Math.round((WIDTH - (cols * slot + (cols - 1) * gap)) / 2);
  const y0 = Math.round((HEIGHT - (rows * slot + (rows - 1) * gap)) / 2);
  return { cols, rows, slot, gap, x0, y0 };
}

/* ---------- glyphs ---------- */
const decoded = new Map<string, Raster>();
export function glyph(key: string): Raster {
  let g = decoded.get(key);
  if (!g) {
    const b64 = GLYPHS[key];
    if (!b64) throw new Error(`no glyph for ${key}`);   // never substitute another icon
    g = decodePng(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    decoded.set(key, g);
  }
  return g;
}

// The website's dumbbell (site/app.js ICON_TOKENS.dumbbell, 24x24 viewBox, fill = currentColor), drawn at `size` px.
const DUMBBELL: ReadonlyArray<readonly [number, number, number, number, number]> =
  [[1, 9, 2.6, 6, 1], [4.2, 6.2, 3.2, 11.6, 1.3], [7, 10.7, 10, 2.6, 1.1], [16.6, 6.2, 3.2, 11.6, 1.3], [20.4, 9, 2.6, 6, 1]];
export function dumbbell(size: number, color: Rgb): Raster {
  const data = new Uint8ClampedArray(size * size * 4), u = size / 24;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let cov = 0;
    for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {   // 4x4 supersampling
      const px = (x + (sx + 0.5) / 4) / u, py = (y + (sy + 0.5) / 4) / u;
      if (DUMBBELL.some(([rx, ry, w, h, r]) => {
        const qx = Math.abs(px - (rx + w / 2)) - (w / 2 - r), qy = Math.abs(py - (ry + h / 2)) - (h / 2 - r);
        return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r <= 0;
      })) cov++;
    }
    const o = (y * size + x) * 4;
    data[o] = color[0]; data[o + 1] = color[1]; data[o + 2] = color[2]; data[o + 3] = Math.round((cov / 16) * 255);
  }
  return { width: size, height: size, data };
}

// area-averaged resize (premultiplied) so a 64 px glyph shrinks without aliasing
export function resize(src: Raster, size: number): Raster {
  const data = new Uint8ClampedArray(size * size * 4), s = src.width / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const x0 = x * s, x1 = x0 + s, y0 = y * s, y1 = y0 + s;
    let r = 0, g = 0, b = 0, a = 0, area = 0;
    for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy++) for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx++) {
      const w = (Math.min(x1, sx + 1) - Math.max(x0, sx)) * (Math.min(y1, sy + 1) - Math.max(y0, sy));
      if (w <= 0 || sx >= src.width || sy >= src.height) continue;
      const o = (sy * src.width + sx) * 4, al = src.data[o + 3] / 255;
      r += src.data[o] * al * w; g += src.data[o + 1] * al * w; b += src.data[o + 2] * al * w; a += al * w; area += w;
    }
    const o = (y * size + x) * 4;
    if (a > 0) { data[o] = r / a; data[o + 1] = g / a; data[o + 2] = b / a; data[o + 3] = (a / area) * 255; }
  }
  return { width: size, height: size, data };
}

/* ---------- canvas ---------- */
type Canvas = { px: Float32Array };   // opaque RGB, 0..255
const cov = (d: number) => Math.min(1, Math.max(0, 0.5 - d));          // signed distance -> pixel coverage
const soft = (d: number, blur: number) => 1 - Math.min(1, Math.max(0, (d + blur) / (2 * blur)));   // blurred edge
// relative luminance (WCAG), 0 = black .. 1 = white
export const luminance = (c: Rgb) => {
  const ch = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]);
};
// below this the card is so dark that darkening it is invisible: the empty slot is lifted instead
export const VERY_DARK = 0.03;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHITE: Rgb = [255, 255, 255], BLACK: Rgb = [0, 0, 0];
function over(c: Canvas, x: number, y: number, col: Rgb, a: number) {
  if (a <= 0 || x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return;
  const o = (y * WIDTH + x) * 3, k = Math.min(1, a);
  c.px[o] += (col[0] - c.px[o]) * k; c.px[o + 1] += (col[1] - c.px[o + 1]) * k; c.px[o + 2] += (col[2] - c.px[o + 2]) * k;
}
// bilinear, premultiplied sample of a glyph at local position (gx, gy) in glyph pixels
function sample(g: Raster, gx: number, gy: number): [number, number, number, number] {
  const x0 = Math.floor(gx - 0.5), y0 = Math.floor(gy - 0.5), fx = gx - 0.5 - x0, fy = gy - 0.5 - y0;
  let r = 0, gg = 0, b = 0, a = 0;
  for (const [dx, dy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]] as const) {
    const x = x0 + dx, y = y0 + dy;
    if (x < 0 || y < 0 || x >= g.width || y >= g.height || w === 0) continue;
    const o = (y * g.width + x) * 4, al = (g.data[o + 3] / 255) * w;
    r += g.data[o] * al; gg += g.data[o + 1] * al; b += g.data[o + 2] * al; a += al;
  }
  return a > 0 ? [r / a, gg / a, b / a, a] : [0, 0, 0, 0];
}

function drawSlot(c: Canvas, s: Slot, cx: number, cy: number, size: number, p: StampParams) {
  const R = size / 2, k = size / 50, em = EM * size;
  const rad = (s.filled ? s.tilt : 0) * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
  const ac = p.ac, bg = p.bg, fg = p.fg;
  // icon raster for this slot
  const iconKey = s.goal || s.gold ? GIFT_KEY : p.icon;
  const iconEm = s.goal ? 1.05 : s.filled ? 1 : 0.9;
  const isDumbbell = iconKey === 'dumbbell';
  const gsize = Math.max(1, Math.round(iconEm * em * (isDumbbell ? 1 : GLYPH_EM)));
  const icon = isDumbbell ? dumbbell(gsize, s.filled ? bg : fg) : resize(glyph(iconKey), gsize);
  const veryDark = luminance(bg) < VERY_DARK;
  const iconAlpha = s.filled || s.goal ? 1 : veryDark ? 0.42 : 0.3, grey = !s.filled && !s.goal;
  // the tick badge (17px, 3px outside the top-right corner), in the stamp's rotated frame
  const bR = 8.5 * k, bx = (p.rtl ? -1 : 1) * (R + 3 * k - bR), by = -R - 3 * k + bR;
  const gold0: Rgb = [0xff, 0xf6, 0xd6], gold1: Rgb = [0xf5, 0xc4, 0x51], gold2: Rgb = [0xc9, 0x8a, 0x12];
  const ringCol: Rgb = s.gold ? [120, 70, 0] : bg, ringA = s.gold ? 0.45 : 0.42;
  const m = Math.ceil(R + 14 * k);
  for (let y = Math.floor(cy - m); y <= Math.ceil(cy + m); y++) for (let x = Math.floor(cx - m); x <= Math.ceil(cx + m); x++) {
    const dx0 = x + 0.5 - cx, dy0 = y + 0.5 - cy;
    const lx = dx0 * cos + dy0 * sin, ly = -dx0 * sin + dy0 * cos;   // stamp frame (undo the tilt)
    const d = Math.hypot(lx, ly) - R, inside = cov(d);
    if (s.filled) {
      // drop shadow 0 3px 8px -2px rgba(0,0,0,.4)
      over(c, x, y, BLACK, 0.4 * soft(Math.hypot(dx0, dy0 - 3 * k) - (R - 2 * k), 4 * k) * (1 - inside));
      if (inside > 0) {
        // radial gradient at 34% 28% of the box, to the farthest corner
        const gx = lx + R - 0.34 * size, gy = ly + R - 0.28 * size, t = Math.min(1, Math.hypot(gx, gy) / (0.977 * size));
        const col = s.gold
          ? (t < 0.55 ? mix(gold0, gold1, t / 0.55) : mix(gold1, gold2, (t - 0.55) / 0.45))
          : (t < 0.52 ? mix(mix(ac, WHITE, 0.35), ac, t / 0.52) : mix(ac, mix(ac, BLACK, 0.22), (t - 0.52) / 0.48));
        over(c, x, y, col, inside);
        // inset 0 -2px 0 rgba(0,0,0,.14) and inset 0 1px 0 rgba(255,255,255,.35)
        over(c, x, y, BLACK, 0.14 * inside * (1 - cov(Math.hypot(lx, ly + 2 * k) - R)));
        over(c, x, y, WHITE, 0.35 * inside * (1 - cov(Math.hypot(lx, ly - 1 * k) - R)));
        // dashed ring: inset 11%, 1.5px wide
        const rr = Math.hypot(lx, ly), ringR = R * 0.78 - 0.75 * k, w = 1.5 * k;
        const ring = cov(Math.abs(rr - ringR) - w / 2);
        if (ring > 0) {
          const dashes = Math.max(8, Math.round((2 * Math.PI * ringR) / (6 * w)));
          const ph = ((Math.atan2(ly, lx) / (2 * Math.PI)) * dashes % 1 + 1) % 1;
          const edge = (ph < 0.5 ? Math.min(ph, 0.5 - ph) : -Math.min(ph - 0.5, 1 - ph)) * (2 * Math.PI * ringR / dashes);
          over(c, x, y, ringCol, ringA * ring * cov(-edge) * inside);
        }
      }
    } else if (s.goal) {
      // 0 0 18px -4px accent glow outside, accent 14% fill, 2px accent inner ring
      over(c, x, y, ac, soft(d + 4 * k, 9 * k) * (1 - inside));
      over(c, x, y, ac, 0.14 * inside);
      over(c, x, y, ac, inside * (1 - cov(d + 2 * k)));
    } else {
      // pressed-in well: black 16%, inset 0 2px 5px rgba(0,0,0,.32), inset 0 -1px 0 rgba(255,255,255,.1);
      // on a very dark card the well is lifted (white 9%) instead, since black cannot get darker
      if (veryDark) over(c, x, y, WHITE, 0.09 * inside);
      else {
        over(c, x, y, BLACK, 0.16 * inside);
        over(c, x, y, BLACK, 0.32 * inside * (1 - soft(Math.hypot(lx, ly - 2 * k) - R, 2.5 * k)));
      }
      over(c, x, y, WHITE, 0.1 * inside * (1 - cov(Math.hypot(lx, ly + 1 * k) - R)));
      // outline in the card's text colour: the slot's full circle is always visible, whatever the background
      over(c, x, y, fg, (veryDark ? 0.5 : 0.38) * inside * (1 - cov(d + 2 * k)));
    }
    // icon (centred), with the website's 0 1px 0 white 30% drop shadow on earned stamps
    const gxp = lx + icon.width / 2, gyp = ly + icon.height / 2;
    if (gxp > -2 && gyp > -2 && gxp < icon.width + 2 && gyp < icon.height + 3) {
      if (s.filled) { const sh = sample(icon, gxp, gyp - k); over(c, x, y, WHITE, 0.3 * sh[3]); }
      const [r, g, b, a] = sample(icon, gxp, gyp);
      if (a > 0) {
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        over(c, x, y, grey ? [l, l, l] : [r, g, b], a * iconAlpha);
      }
    }
    if (s.filled) {
      // tick badge: fg disc with 0 1px 3px rgba(0,0,0,.35) shadow and a bg "✓"
      const bd = Math.hypot(lx - bx, ly - by) - bR;
      over(c, x, y, BLACK, 0.35 * soft(Math.hypot(lx - bx, ly - by - k) - bR, 1.5 * k) * (1 - cov(bd)));
      const disc = cov(bd);
      if (disc > 0) {
        over(c, x, y, fg, disc);
        const ux = (lx - bx) / k, uy = (ly - by) / k, sw = 1.7;
        const seg = (ax: number, ay: number, ex: number, ey: number) => {
          const vx = ex - ax, vy = ey - ay, h = Math.max(0, Math.min(1, ((ux - ax) * vx + (uy - ay) * vy) / (vx * vx + vy * vy)));
          return Math.hypot(ux - ax - vx * h, uy - ay - vy * h) - sw / 2;
        };
        over(c, x, y, bg, disc * cov(Math.min(seg(-3.3, 0.2, -1, 2.6), seg(-1, 2.6, 3.4, -2.6)) * k));
      }
    }
  }
}

export function renderStamps(p: StampParams): Raster {
  const slots = slotStates(p.required, p.balance), L = layout(slots.length);
  const c: Canvas = { px: new Float32Array(WIDTH * HEIGHT * 3) };
  for (let i = 0; i < WIDTH * HEIGHT; i++) { c.px[i * 3] = p.bg[0]; c.px[i * 3 + 1] = p.bg[1]; c.px[i * 3 + 2] = p.bg[2]; }
  // draw order: unearned first, then earned (their shadows and badges overlap neighbours, as on the website)
  const order = slots.map((s, i) => [s, i] as const).sort((a, b) => Number(a[0].filled) - Number(b[0].filled) || a[1] - b[1]);
  for (const [s, i] of order) {
    const col = p.rtl ? L.cols - 1 - (i % L.cols) : i % L.cols, row = Math.floor(i / L.cols);   // RTL: grid flows from the right
    drawSlot(c, s, L.x0 + col * (L.slot + L.gap) + L.slot / 2, L.y0 + row * (L.slot + L.gap) + L.slot / 2, L.slot, p);
  }
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    data[i * 4] = c.px[i * 3]; data[i * 4 + 1] = c.px[i * 3 + 1]; data[i * 4 + 2] = c.px[i * 3 + 2]; data[i * 4 + 3] = 255;
  }
  return { width: WIDTH, height: HEIGHT, data };
}
