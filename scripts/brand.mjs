// Builds every brand asset from code, so they stay consistent and can be regenerated:
// wordmark, mark, favicons, app icons, OG and social images, custom icons, font files.
// Text is converted to outlines with opentype.js, so no asset depends on installed fonts.
// Run: node scripts/brand.mjs   (needs rsvg-convert and ImageMagick for PNG and ICO)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const opentype = require('opentype.js');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FS = join(ROOT, 'node_modules/@fontsource');
const out = (...p) => { const f = join(ROOT, ...p); mkdirSync(dirname(f), { recursive: true }); return f; };
const toBuf = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const font = f => opentype.parse(toBuf(readFileSync(join(FS, f))));
const UNBOUNDED = font('unbounded/files/unbounded-latin-800-normal.woff');
const INTER = font('inter-tight/files/inter-tight-latin-600-normal.woff');
const MONO = font('geist-mono/files/geist-mono-latin-400-normal.woff');

// The brand colours as they appear on screen (the story writes raw values, see brand/README.md).
const C = { paper: '#E2DCCE', ink: '#010101', ultra: '#030BFF', lime: '#90FF0C', pink: '#FF73A2', verm: '#FF1206' };

const png = (svgFile, pngFile, w, h = w) => execFileSync('rsvg-convert', ['-w', String(w), '-h', String(h), '-o', pngFile, svgFile]);
/** PNG at a given width, keeping the SVG's own aspect ratio. */
const pngWide = (svgFile, pngFile, w) => {
  const [, sw, sh] = readFileSync(svgFile, 'utf8').match(/width="([\d.]+)" height="([\d.]+)"/);
  png(svgFile, pngFile, w, Math.round((w * Number(sh)) / Number(sw)));
};
const r = n => Math.round(n * 100) / 100;

/** Text as one outlined path, with tracking in em. Returns { d, width }. */
function textPath(f, text, x, y, size, tracking = 0) {
  let cx = x, d = '';
  const glyphs = f.stringToGlyphs(text);
  glyphs.forEach((g, i) => {
    d += g.getPath(cx, y, size).toPathData(2);
    const kern = i < glyphs.length - 1 ? f.getKerningValue(g, glyphs[i + 1]) : 0;
    cx += ((g.advanceWidth + kern) / f.unitsPerEm) * size + tracking * size;
  });
  return { d, width: cx - x - tracking * size };
}

/* ---------- wordmark: WRAIPPED in Unbounded, with AI drawn in lines ---------- */
function wordmark(fg, bg, stripe = fg) {
  const size = 100, y = 100, tr = -0.01;
  const parts = [['WR', false], ['AI', true], ['PPED', false]];
  let x = 0, solid = '', lined = '';
  for (const [t, isLined] of parts) {
    const p = textPath(UNBOUNDED, t, x, y, size, tr);
    if (isLined) lined += p.d; else solid += p.d;
    x += p.width + tr * size;
  }
  const w = Math.ceil(x), top = y - size * 0.74, capH = size * 0.74;
  // Seven lines through the A and I: one line, one week, read between them.
  const n = 7, pitch = capH / n;
  const stripes = Array.from({ length: n }, (_, i) => `<rect x="0" y="${r(top + i * pitch)}" width="${w}" height="${r(pitch * 0.56)}"/>`).join('');
  const pad = 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${r(top - pad)} ${w + 2 * pad} ${r(capH + 2 * pad)}" width="${w + 2 * pad}" height="${r(capH + 2 * pad)}">
${bg ? `<rect x="${-pad}" y="${r(top - pad)}" width="${w + 2 * pad}" height="${r(capH + 2 * pad)}" fill="${bg}"/>` : ''}<title>Wraipped</title>
<defs><clipPath id="ai"><path d="${lined}"/></clipPath></defs>
<path d="${solid}" fill="${fg}"/>
<g clip-path="url(#ai)" fill="${stripe}">${stripes}</g>
</svg>`;
}

/* ---------- the mark: lines bending around a lens ---------- */
function mark({ bg = C.ink, fg = C.paper, lens = null, lines = 9, weight = 20, radius = 112, size = 512 } = {}) {
  const x0 = size * 0.14, x1 = size * 0.86, cy = size / 2, gap = (size * 0.66) / (lines - 1);
  const paths = [];
  for (let k = 0; k < lines; k++) {
    const y0 = cy + (k - (lines - 1) / 2) * gap, side = Math.sign(y0 - cy);
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const x = x0 + ((x1 - x0) * i) / 64;
      const bump = Math.exp(-(((x - size / 2) / (size * 0.17)) ** 2)) * Math.exp(-(((y0 - cy) / (size * 0.3)) ** 2));
      pts.push(`${r(x)},${r(y0 + side * bump * size * 0.12)}`);
    }
    paths.push(`<polyline points="${pts.join(' ')}"/>`);
  }
  const ring = lens ? `<circle cx="${size / 2}" cy="${cy}" r="${r(size * 0.115)}" fill="${lens}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><title>Wraipped</title>
<rect width="${size}" height="${size}" rx="${radius}" fill="${bg}"/>
<g fill="none" stroke="${fg}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round">${paths.join('')}</g>${ring}
</svg>`;
}

/* ---------- write the logo set ---------- */
const files = {
  'brand/logo/wraipped-wordmark-ink.svg': wordmark(C.ink, null),
  'brand/logo/wraipped-wordmark-paper.svg': wordmark(C.paper, null),
  'brand/logo/wraipped-wordmark-on-ink.svg': wordmark(C.paper, C.ink, C.lime),
  'brand/logo/wraipped-wordmark-on-paper.svg': wordmark(C.ink, C.paper),
  'brand/icon/wraipped-mark.svg': mark(),
  'brand/icon/wraipped-mark-lime.svg': mark({ fg: C.lime }),
  'brand/icon/wraipped-mark-paper.svg': mark({ bg: C.paper, fg: C.ink }),
  'brand/icon/wraipped-mark-lens.svg': mark({ lens: C.lime }),
  'brand/favicon/favicon.svg': mark({ lines: 5, weight: 40, radius: 120 }),
};
for (const [f, svg] of Object.entries(files)) writeFileSync(out(f), svg);

for (const s of [1024, 512, 192, 180, 48, 32, 16]) {
  const src = s <= 48 ? 'brand/favicon/favicon.svg' : 'brand/icon/wraipped-mark.svg';
  png(join(ROOT, src), out(`brand/icon/png/wraipped-mark-${s}.png`), s);
}
png(join(ROOT, 'brand/icon/wraipped-mark-lime.svg'), out('brand/icon/png/wraipped-mark-lime-1024.png'), 1024);
for (const v of ['on-paper', 'on-ink', 'ink', 'paper']) pngWide(join(ROOT, `brand/logo/wraipped-wordmark-${v}.svg`), out(`brand/logo/png/wraipped-wordmark-${v}.png`), 2400);
execFileSync('convert', [16, 32, 48].map(s => join(ROOT, `brand/icon/png/wraipped-mark-${s}.png`)).concat(out('brand/favicon/favicon.ico')));

/* ---------- OG and social images: headline outlined, lines on the right ---------- */
function linesBlock(x, y, w, h, fg, n = 22, lensColor = null) {
  const cx = x + w / 2, cy = y + h / 2, gap = h / (n - 1);
  let s = '';
  for (let k = 0; k < n; k++) {
    const y0 = y + k * gap, side = Math.sign(y0 - cy) || 1, pts = [];
    for (let i = 0; i <= 80; i++) {
      const px = x + (w * i) / 80;
      const bump = Math.exp(-(((px - cx) / (w * 0.2)) ** 2)) * Math.exp(-(((y0 - cy) / (h * 0.28)) ** 2));
      pts.push(`${r(px)},${r(y0 + side * bump * h * 0.09)}`);
    }
    s += `<polyline points="${pts.join(' ')}"/>`;
  }
  const lens = lensColor ? `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(h * 0.075)}" fill="${lensColor}"/>` : '';
  return `<g fill="none" stroke="${fg}" stroke-width="${r(gap * 0.32)}" stroke-linecap="round">${s}</g>${lens}`;
}

function headline(lines, x, y, size, color, f = INTER, tracking = -0.05, leading = 0.92) {
  return lines.map((t, i) => `<path fill="${color}" d="${textPath(f, t, x, y + i * size * leading, size, tracking).d}"/>`).join('');
}
const monoText = (t, x, y, size, color, tracking = 0.22) => `<path fill="${color}" d="${textPath(MONO, t, x, y, size, tracking).d}"/>`;

function card(w, h, { bg, fg, accent, title, kicker = 'WRAIPPED.COM', titleSize, lens = true }) {
  if (w / h > 1.5) return wideCard(w, h, { bg, fg, accent, title, kicker, titleSize, lens });
  const pad = Math.round(w * 0.07);
  const top = pad + titleSize * 0.8 + w * 0.04;
  const wm = wordmark(fg, null, accent).replace(/<\/?svg[^>]*>/g, '').replace(/<title>.*?<\/title>/, '').replace('id="ai"', `id="ai${w}x${h}"`).replace('url(#ai)', `url(#ai${w}x${h})`);
  const [, wmW, wmH] = wordmark(fg, null).match(/width="([\d.]+)" height="([\d.]+)"/).map(Number);
  const wmScale = (w * 0.36) / wmW;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
<rect width="${w}" height="${h}" fill="${bg}"/>
${monoText(kicker, pad, pad + w * 0.018, w * 0.018, fg)}
${headline(title, pad, top + w * 0.04, titleSize, fg)}
${linesBlock(pad * 0.5, h * 0.5, w - pad, h * 0.32, fg, 18, lens ? accent : null)}
<g transform="translate(${pad} ${r(h - pad - wmH * wmScale)}) scale(${r(wmScale)}) translate(8 -18)">${wm}</g>
</svg>`;
}

/** Landscape layout (OG, banners): words on the left, lines on the right. */
function wideCard(w, h, { bg, fg, accent, title, kicker, titleSize, lens }) {
  const pad = Math.round(h * 0.11);
  const [, wmW, wmH] = wordmark(fg, null).match(/width="([\d.]+)" height="([\d.]+)"/).map(Number);
  const wmScale = (h * 0.11) / wmH;
  const wm = wordmark(fg, null, accent).replace(/<\/?svg[^>]*>/g, '').replace(/<title>.*?<\/title>/, '').replace('id="ai"', `id="ai${w}x${h}"`).replace('url(#ai)', `url(#ai${w}x${h})`);
  const textTop = pad + h * 0.06 + titleSize;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
<rect width="${w}" height="${h}" fill="${bg}"/>
${monoText(kicker, pad, pad + h * 0.03, h * 0.032, fg)}
${headline(title, pad, textTop, titleSize, fg)}
${linesBlock(w * 0.6, pad, w * 0.4 - pad, h - 2 * pad, fg, 16, lens ? accent : null)}
<g transform="translate(${pad} ${r(h - pad - wmH * wmScale)}) scale(${r(wmScale)}) translate(8 -18)">${wm}</g>
</svg>`;
}

const social = {
  'marketing/assets/og-image.svg': card(1200, 630, { bg: C.paper, fg: C.ink, accent: C.ultra, title: ['Your year', 'with AI.', 'Read between', 'the lines.'], titleSize: 76 }),
  'marketing/assets/social-square.svg': card(1080, 1080, { bg: C.ink, fg: C.paper, accent: C.lime, title: ['Your year with AI,', 'read between', 'the lines.'], titleSize: 104 }),
  'marketing/assets/social-portrait.svg': card(1080, 1350, { bg: C.ultra, fg: C.paper, accent: C.lime, title: ['Your ChatGPT', 'or Claude year,', 'as a story.'], titleSize: 104 }),
  'marketing/assets/social-story.svg': card(1080, 1920, { bg: C.ink, fg: C.paper, accent: C.lime, title: ['Your year', 'with AI.', 'Read between', 'the lines.'], titleSize: 128 }),
  'marketing/assets/linkedin-banner.svg': card(1584, 396, { bg: C.paper, fg: C.ink, accent: C.ultra, title: ['Your year with AI,', 'read between the lines.'], titleSize: 64 }),
};
// Only the PNGs live in the repo. The SVG sources go to a temporary folder and are deleted after.
const tmp = mkdtempSync(join(tmpdir(), 'wraipped-social-'));
try {
  for (const [f, svg] of Object.entries(social)) {
    const src = join(tmp, f.split('/').pop());
    writeFileSync(src, svg);
    const m = svg.match(/width="(\d+)" height="(\d+)"/);
    png(src, out(f.replace('.svg', '.png')), Number(m[1]), Number(m[2]));
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

/* ---------- fonts with their licenses ---------- */
for (const [pkg, file] of [
  ['unbounded', 'unbounded-latin-800-normal'], ['inter-tight', 'inter-tight-latin-400-normal'], ['inter-tight', 'inter-tight-latin-600-normal'], ['geist-mono', 'geist-mono-latin-400-normal'],
]) {
  for (const ext of ['woff2', 'woff']) copyFileSync(join(FS, pkg, 'files', `${file}.${ext}`), out(`brand/fonts/${pkg}/${file}.${ext}`));
  copyFileSync(join(FS, pkg, 'LICENSE'), out(`brand/fonts/${pkg}/OFL.txt`));
}

/* ---------- custom icons: 24px grid, 2px round strokes ---------- */
const ICONS = JSON.parse(readFileSync(join(ROOT, 'brand/icons/icons.json'), 'utf8'));
const iconSvg = inner => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
for (const [name, inner] of Object.entries(ICONS)) writeFileSync(out(`brand/icons/svg/${name}.svg`), iconSvg(inner) + '\n');
writeFileSync(out('brand/icons/sprite.svg'), `<svg xmlns="http://www.w3.org/2000/svg">${Object.entries(ICONS).map(([n, i]) => `<symbol id="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${i}</symbol>`).join('')}</svg>\n`);
// A contact sheet, so the set can be reviewed at a glance.
const names = Object.keys(ICONS), cols = 9;
writeFileSync(out('brand/icons/sheet.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols * 64} ${Math.ceil(names.length / cols) * 64}" width="${cols * 128}" height="${Math.ceil(names.length / cols) * 128}"><rect width="100%" height="100%" fill="${C.paper}"/>${names.map((n, i) => `<g transform="translate(${(i % cols) * 64 + 16} ${Math.floor(i / cols) * 64 + 16}) scale(1.333)" fill="none" stroke="${C.ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</g>`).join('')}</svg>`);
png(join(ROOT, 'brand/icons/sheet.svg'), out('brand/icons/sheet.png'), cols * 128, Math.ceil(names.length / cols) * 128);

/* ---------- website copies ---------- */
const web = (...p) => out('apps/web', ...p);
copyFileSync(join(ROOT, 'brand/favicon/favicon.svg'), web('app/icon.svg'));
copyFileSync(join(ROOT, 'brand/favicon/favicon.ico'), web('app/favicon.ico'));
copyFileSync(join(ROOT, 'brand/icon/png/wraipped-mark-180.png'), web('app/apple-icon.png'));
copyFileSync(join(ROOT, 'marketing/assets/og-image.png'), web('app/opengraph-image.png'));
copyFileSync(join(ROOT, 'marketing/assets/og-image.png'), web('app/twitter-image.png'));
copyFileSync(join(ROOT, 'brand/icon/png/wraipped-mark-192.png'), web('public/icon-192.png'));
copyFileSync(join(ROOT, 'brand/icon/png/wraipped-mark-512.png'), web('public/icon-512.png'));
copyFileSync(join(ROOT, 'brand/icons/icons.json'), web('lib/icons.json'));
// The plugin directory listing icon: square PNG, 512 to 2048 px.
copyFileSync(join(ROOT, 'brand/icon/png/wraipped-mark-lime-1024.png'), out('plugins/wraipped/.claude-plugin/icon.png'));
writeFileSync(web('lib/wordmark.ts'), `// Generated by scripts/brand.mjs. The wordmark as outlines, for the site header and footer.\nexport const WORDMARK = ${JSON.stringify(wordmark('currentColor', null, 'currentColor'))};\n`);
console.log('brand assets written');
