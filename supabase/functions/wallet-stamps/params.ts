// Request validation for the stamp-grid image (pure, unit-tested).
// URLs are canonical on purpose: the raw query string must be exactly
//   v=<1..RENDER_VERSION>&i=<icon>&r=<1..20>&n=<0..20>&bg=<RRGGBB>&fg=<RRGGBB>&ac=<RRGGBB>&d=<l|r>
// in this order, each parameter once, matched on the raw text (no percent-decoding, no '+', no leading zeros,
// upper-case hex, lower-case icon keys). That keeps one URL per image (Google and any CDN cache by URL), and nothing
// about a customer can ever be put into one.
//   v   renderer version                         i   icon key (ICON_KEYS)
//   r   slots = programs.required                n   stamps earned (clamped to r when drawing)
//   bg / fg / ac   card colours                  d   reading direction: r = right-to-left (Arabic), l = left-to-right

export const RENDER_VERSION = 2;   // 2: 40 px margin + outlined empty slots (v=1 URLs still accepted, drawn as v2)
export const MAX_SLOTS = 20;   // site/app.js passHTML shows at most 20 slots; the designer allows up to 20 stamps

// The stamp icons the merchant can pick (site/app.js EMOJIS), same order. Keys are the Unicode code points in lower-case
// hex without the FE0F variation selector, plus 'dumbbell' (drawn from the website's own SVG, see render.ts).
export const ICONS: ReadonlyArray<readonly [emoji: string, key: string]> = [
  ['☕', '2615'], ['🧋', '1f9cb'], ['🍔', '1f354'], ['🍕', '1f355'], ['🌯', '1f32f'], ['🍰', '1f370'],
  ['🥐', '1f950'], ['🍩', '1f369'], ['🍦', '1f366'], ['🌸', '1f338'], ['✂️', '2702'], ['💈', '1f488'],
  ['💅', '1f485'], ['✨', '2728'], ['dumbbell', 'dumbbell'], ['🛍️', '1f6cd'], ['🩺', '1fa7a'], ['🚗', '1f697'],
  ['🔧', '1f527'], ['⭐', '2b50'], ['💎', '1f48e'], ['🎁', '1f381'], ['❤️', '2764'], ['🌿', '1f33f'],
];
export const ICON_KEYS: ReadonlySet<string> = new Set(ICONS.map(([, k]) => k));
export const GIFT_KEY = '1f381';   // the reward slot always shows 🎁, as on the website

export type Rgb = readonly [number, number, number];
export type StampParams = { v: number; icon: string; required: number; balance: number; bg: Rgb; fg: Rgb; ac: Rgb; rtl: boolean };

const CANONICAL = /^v=([0-9]+)&i=([0-9a-z]+)&r=([0-9]+)&n=([0-9]+)&bg=([0-9A-F]{6})&fg=([0-9A-F]{6})&ac=([0-9A-F]{6})&d=([lr])$/;
const int = (s: string, min: number, max: number): number | null =>
  /^(0|[1-9][0-9]{0,2})$/.test(s) && +s >= min && +s <= max ? +s : null;
const rgb = (s: string): Rgb => [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];

// query: the raw query string without the leading '?', exactly as received (URL.search.slice(1)); never decoded
export function parseParams(query: string): StampParams | null {
  const m = CANONICAL.exec(query);
  if (!m) return null;
  const [, vs, icon, rs, ns, bg, fg, ac, d] = m;
  const v = int(vs, 1, RENDER_VERSION), required = int(rs, 1, MAX_SLOTS), n = int(ns, 0, MAX_SLOTS);
  if (v === null || required === null || n === null || !ICON_KEYS.has(icon)) return null;
  return { v, icon, required, balance: Math.min(n, required), bg: rgb(bg), fg: rgb(fg), ac: rgb(ac), rtl: d === 'r' };
}
