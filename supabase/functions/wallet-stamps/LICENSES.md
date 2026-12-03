# Third-party material in `wallet-stamps`

| What | Where | Source | Licence |
|---|---|---|---|
| Emoji glyphs (23 PNG images, 64x64) | `glyphs.ts` (base64) | Noto Color Emoji, Copyright Google Inc., taken from the npm package `emoji-datasource-google@16.0.0` (`img/google/64/`), regenerated with `tools/build_glyphs.mjs` | Apache License 2.0 — https://github.com/googlefonts/noto-emoji/blob/main/LICENSE (the npm package itself is MIT; its README states the Google/Noto images are Apache 2.0) |
| zlib compression (`npm:fflate@0.8.3/browser`, the browser entry point) | imported by `png.ts` | https://github.com/101arrowz/fflate | MIT |

The dumbbell icon is not an emoji: it is drawn from the website's own SVG geometry (`site/app.js`, `ICON_TOKENS.dumbbell`), project code.

The images are used unmodified (only scaled when the stamp grid is drawn).
