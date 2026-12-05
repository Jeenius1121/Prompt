/* Renders the legacy launcher PNGs (Android < 8 fallbacks, also used by some installers) from
 * public/icon.svg. The adaptive icon and the splash logo are vector drawables in android/app/src/main/res.
 *
 *   node scripts/make-icons.cjs [--preview <file.png>]
 *
 * --preview also writes a picture of the adaptive icon as launchers mask it (circle, squircle, square),
 * drawn with the same transforms as the vector drawables, to check the sparkles sit in the safe zone.
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const res = path.join(root, 'android/app/src/main/res');
const svg = fs.readFileSync(path.join(root, 'public/icon.svg'), 'utf8');
const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const defs = inner.match(/<defs>[\s\S]*?<\/defs>/)[0];
const glyph = inner.replace(/<defs>[\s\S]*?<\/defs>/, '').replace(/<rect[^>]*\/>/, '');

const DENSITIES = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

const square = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-12 -12 536 536">${inner}</svg>`;
const round = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-8 -8 528 528">${defs}<circle cx="256" cy="256" r="256" fill="url(#g)"/><g transform="translate(256 256) scale(0.82) translate(-268 -256)">${glyph}</g></svg>`;

// Same numbers as drawable/ic_launcher_foreground.xml (scale 0.13761, translate 17.12 18.77 on a 108 grid).
const adaptive = (size, mask, id) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="18 18 72 72">${defs.replace('x2="1" y2="1"', 'x2="1" y2="1" gradientUnits="objectBoundingBox"')}
    <clipPath id="${id}">${mask}</clipPath>
    <g clip-path="url(#${id})"><rect x="0" y="0" width="108" height="108" fill="url(#g)"/>
    <g transform="translate(17.12 18.77) scale(0.13761)">${glyph}</g></g>
    <circle cx="54" cy="54" r="33" fill="none" stroke="rgba(255,255,255,.35)" stroke-dasharray="1 1" stroke-width="0.4"/></svg>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const render = async (markup, file) => {
    await page.setContent(`<body style="margin:0;background:transparent">${markup}</body>`);
    await page.locator('svg').first().screenshot({ path: file, omitBackground: true });
  };
  for (const [density, size] of Object.entries(DENSITIES)) {
    await render(square(size), path.join(res, `mipmap-${density}`, 'ic_launcher.png'));
    await render(round(size), path.join(res, `mipmap-${density}`, 'ic_launcher_round.png'));
  }
  const previewArg = process.argv.indexOf('--preview');
  if (previewArg > -1) {
    const masks = [
      '<circle cx="54" cy="54" r="36"/>',
      '<rect x="18" y="18" width="72" height="72" rx="22"/>',
      '<rect x="18" y="18" width="72" height="72" rx="6"/>',
    ];
    await page.setContent(
      `<body style="margin:0;padding:24px;display:flex;gap:24px;background:#2a2540">${masks.map((m, i) => adaptive(192, m, `mask${i}`)).join('')}</body>`,
    );
    await page.screenshot({ path: process.argv[previewArg + 1], fullPage: true });
  }
  await browser.close();
  console.log('Icons written to', path.relative(root, res));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
