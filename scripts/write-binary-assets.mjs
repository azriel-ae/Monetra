#!/usr/bin/env node
/**
 * Generates the binary assets (PNG icons, fonts) into public/:
 *
 *  - Fonts are copied from the npm packages @fontsource-variable/inter and
 *    @fontsource-variable/fraunces (latin subset, standard axes: wght + opsz).
 *    npm guarantees byte-identical files on every machine — no binaries in git.
 *
 *  - PNG icons are rasterised from the SVG sources in public/icons/ and
 *    public/favicon.svg using sharp — vector first, so every build is crisp.
 *
 *  - Two notification images (badge-96.png, notif-banner.png) have no vector
 *    source and are kept as base64 text under scripts/assets/.
 *
 * The repository therefore stays 100 % text (reviewable diffs, no binary merge
 * conflicts) while `npm run build` / `npm start` always produce deterministic
 * assets. Runs automatically via the `prebuild` / `prestart` npm hooks.
 */
import { copyFileSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assets = join(root, 'scripts', 'assets');

/** Fonts: npm package file -> public/ path. */
const FONTS = {
  'node_modules/@fontsource-variable/inter/files/inter-latin-standard-normal.woff2':
    'public/fonts/inter-var.woff2',
  'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-standard-normal.woff2':
    'public/fonts/fraunces-var.woff2',
};

/** Icons: [svg source, png target, pixel size] — rasterised with sharp. */
const ICONS = [
  ['public/favicon.svg', 'public/favicon-32.png', 32],
  ['public/icons/icon-192.svg', 'public/icons/icon-192.png', 192],
  ['public/icons/icon-512.svg', 'public/icons/icon-512.png', 512],
  ['public/icons/maskable.svg', 'public/icons/icon-192-maskable.png', 192],
  ['public/icons/maskable.svg', 'public/icons/icon-512-maskable.png', 512],
];

/** Notification images without a vector source: target -> base64 source. */
const BASE64 = {
  'public/icons/badge-96.png': 'badge-96.png.b64',
  'public/icons/notif-banner.png': 'notif-banner.png.b64',
};

let written = 0;

for (const [from, to] of Object.entries(FONTS)) {
  const out = join(root, to);
  mkdirSync(dirname(out), { recursive: true });
  copyFileSync(join(root, from), out);
  written++;
}

for (const [svg, png, size] of ICONS) {
  const out = join(root, png);
  mkdirSync(dirname(out), { recursive: true });
  await sharp(join(root, svg)).resize(size, size).png().toFile(out);
  written++;
}

for (const [target, source] of Object.entries(BASE64)) {
  const out = join(root, target);
  mkdirSync(dirname(out), { recursive: true });
  const b64 = readFileSync(join(assets, source), 'utf8').replace(/\s+/g, '');
  writeFileSync(out, Buffer.from(b64, 'base64'));
  written++;
}

console.log(`[assets] ${written} binary assets generated (fonts from npm, icons from SVG).`);
