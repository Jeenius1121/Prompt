/* Packages a release from dist/ (run `npm run build` first):
 *
 *   release/bundle-<version>.zip   the web app, installed by the in-app updater (no APK needed)
 *   release/latest.json            the manifest the app reads (src/lib/updater.ts)
 *   release/notes.md               release notes, from the CHANGELOG.md section of this version
 *
 * The CI workflow adds release/PromptParfait-<version>.apk and publishes everything as the GitHub
 * release v<version>. Bump "nativeMinVersion" in package.json whenever the Android side changes
 * (plugins, Capacitor, Android config): older APKs are then asked to install the new APK.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { zipSync } from 'fflate';

const root = resolve(import.meta.dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = String(pkg.version);
const nativeMinVersion = String(pkg.nativeMinVersion || version);
const repo = process.env.GITHUB_REPOSITORY || 'Jeenius1121/Prompt';
const dist = join(root, 'dist');
const out = join(root, 'release');

const fail = (message) => {
  console.error(`make-bundle: ${message}`);
  process.exit(1);
};

const semver = /^\d+\.\d+\.\d+$/;
if (!semver.test(version)) fail(`version "${version}" must look like 1.2.3`);
if (!semver.test(nativeMinVersion)) fail(`nativeMinVersion "${nativeMinVersion}" must look like 1.2.3`);
const num = (v) => v.split('.').reduce((acc, part) => acc * 1000 + Number(part), 0);
if (num(nativeMinVersion) > num(version)) fail(`nativeMinVersion ${nativeMinVersion} is newer than version ${version}`);
if (!existsSync(join(dist, 'index.html'))) fail('dist/index.html is missing: run `npm run build` first');

// ------------------------------------------------------------------ bundle zip
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

// Fixed dates and sorted entries: the same dist/ always gives the same zip, hence the same checksum.
const MTIME = new Date('2020-01-01T00:00:00');
const entries = {};
for (const file of walk(dist).sort()) {
  entries[relative(dist, file).split(sep).join('/')] = [readFileSync(file), { mtime: MTIME }];
}
const zip = zipSync(entries, { level: 9 });
const checksum = createHash('sha256').update(zip).digest('hex');

// ------------------------------------------------------------------ notes
function changelogSection(v) {
  const file = join(root, 'CHANGELOG.md');
  if (!existsSync(file)) return '';
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^##\\s+\\[?v?${v.replace(/\./g, '\\.')}\\]?(\\s|$)`).test(l));
  if (start < 0) return '';
  const end = lines.findIndex((l, i) => i > start && /^##\s/.test(l));
  return lines
    .slice(start + 1, end < 0 ? undefined : end)
    .join('\n')
    .trim();
}

const notesMd = changelogSection(version);
if (!notesMd) console.warn(`make-bundle: no "## ${version}" section in CHANGELOG.md, empty release notes`);
// Plain text for the in-app "what's new" sheet.
const notesText = notesMd
  .split('\n')
  .map((l) => l.replace(/^\s*[-*]\s+/, '• ').replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1'))
  .join('\n');

// ------------------------------------------------------------------ manifest
const base = `https://github.com/${repo}/releases/download/v${version}`;
const manifest = {
  version,
  bundleUrl: `${base}/bundle-${version}.zip`,
  checksum,
  minNativeVersion: nativeMinVersion,
  apkUrl: `${base}/PromptParfait-${version}.apk`,
  notes: notesText,
  date: new Date().toISOString(),
};

mkdirSync(out, { recursive: true });
writeFileSync(join(out, `bundle-${version}.zip`), zip);
writeFileSync(join(out, 'latest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(
  join(out, 'notes.md'),
  `${notesMd || '_Pas de notes pour cette version._'}

---

**Installer** : télécharge \`PromptParfait-${version}.apk\` ci-dessous sur ton téléphone Android et ouvre-le.
Déjà installée ? L’application se met à jour toute seule (Réglages → Mises à jour).
`,
);

console.log(
  `release/bundle-${version}.zip  ${(zip.length / 1024).toFixed(0)} KB  sha256 ${checksum}\n` +
    `release/latest.json  minNativeVersion ${nativeMinVersion}  ${Object.keys(entries).length} files`,
);
