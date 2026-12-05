import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { App } from '@capacitor/app';
import { CapacitorUpdater, type BundleInfo } from '@capgo/capacitor-updater';
import { APP_VERSION, UPDATE_MANIFEST_URL } from '../version';

/**
 * Live updates ("OTA").
 *
 * Every release published by the GitHub workflow contains:
 *  - bundle-<version>.zip : the web app (HTML/JS/CSS) — installed inside the app, no APK needed;
 *  - PromptParfait-<version>.apk : the full app, only needed when native code changed;
 *  - latest.json : the manifest read here.
 */
export interface UpdateManifest {
  version: string;
  bundleUrl: string;
  /** SHA-256 (hex) of the bundle zip, verified by the native updater. */
  checksum: string;
  /** Oldest installed APK version able to run this bundle. */
  minNativeVersion: string;
  apkUrl: string;
  notes: string;
  date: string;
}

export type UpdateCheck =
  | { status: 'unsupported' }
  | { status: 'up-to-date'; latest: UpdateManifest }
  | { status: 'bundle'; latest: UpdateManifest }
  | { status: 'native'; latest: UpdateManifest; nativeVersion: string };

export const updatesSupported = (): boolean => Capacitor.isNativePlatform();

/** Compares two "x.y.z" versions. Returns <0, 0 or >0. */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function parseVersion(v: string): number[] {
  const core = String(v ?? '')
    .trim()
    .replace(/^v/i, '')
    .split(/[-+]/)[0];
  const parts = core.split('.').map((p) => parseInt(p, 10));
  return [0, 1, 2].map((i) => (Number.isFinite(parts[i]) ? parts[i] : 0));
}

/** Must run first at every start: confirms the current bundle works (otherwise the updater rolls back). */
export async function notifyReady(): Promise<void> {
  if (!updatesSupported()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    /* never blocks the app */
  }
}

export function validateManifest(data: unknown): UpdateManifest {
  const d = (typeof data === 'string' ? JSON.parse(data) : data) as Partial<UpdateManifest> | null;
  if (!d || typeof d !== 'object') throw new Error('Manifeste de mise à jour illisible');
  const required: (keyof UpdateManifest)[] = ['version', 'bundleUrl', 'checksum'];
  for (const k of required) {
    if (!d[k] || typeof d[k] !== 'string') throw new Error(`Manifeste incomplet (${k})`);
  }
  if (!/^[a-f0-9]{64}$/.test(String(d.checksum))) throw new Error('Empreinte du paquet invalide');
  return {
    version: String(d.version),
    bundleUrl: String(d.bundleUrl),
    checksum: String(d.checksum),
    minNativeVersion: String(d.minNativeVersion || '0.0.0'),
    apkUrl: String(d.apkUrl || ''),
    notes: String(d.notes || ''),
    date: String(d.date || ''),
  };
}

export async function fetchManifest(): Promise<UpdateManifest> {
  const url = `${UPDATE_MANIFEST_URL}?t=${Date.now()}`;
  if (updatesSupported()) {
    // Native HTTP: follows GitHub's redirects and is not subject to CORS.
    const res = await CapacitorHttp.get({ url, connectTimeout: 15000, readTimeout: 15000 });
    if (res.status === 404) throw new Error('Aucune version publiée pour le moment');
    if (res.status < 200 || res.status >= 300) throw new Error(`Serveur de mises à jour indisponible (${res.status})`);
    return validateManifest(res.data);
  }
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Serveur de mises à jour indisponible (${res.status})`);
  return validateManifest(await res.json());
}

export async function getNativeVersion(): Promise<string | null> {
  if (!updatesSupported()) return null;
  try {
    return (await App.getInfo()).version;
  } catch {
    return null;
  }
}

export function decideUpdate(
  latest: UpdateManifest,
  currentVersion: string,
  nativeVersion: string | null,
  skippedVersion: string | null = null,
): UpdateCheck {
  if (compareVersions(latest.version, currentVersion) <= 0) return { status: 'up-to-date', latest };
  // A version that crashed and was undone from the crash screen is only installed again on request.
  if (skippedVersion && compareVersions(latest.version, skippedVersion) === 0) return { status: 'up-to-date', latest };
  if (nativeVersion && compareVersions(latest.minNativeVersion, nativeVersion) > 0) {
    return { status: 'native', latest, nativeVersion };
  }
  return { status: 'bundle', latest };
}

/** `manual`: asked by the user, so a version skipped after a crash is offered again. */
export async function checkForUpdate(manual = false): Promise<UpdateCheck> {
  if (!updatesSupported()) return { status: 'unsupported' };
  const [latest, nativeVersion] = await Promise.all([fetchManifest(), getNativeVersion()]);
  return decideUpdate(latest, APP_VERSION, nativeVersion, manual ? null : readStorage(SKIP_KEY));
}

/**
 * Downloads (or reuses) the bundle. It is installed at the next launch (applyPendingBundle), before the
 * user starts doing anything, or right away with applyBundleNow. Not with the plugin's next(): that would
 * reload the app the next time it goes to the background, e.g. while the user picks an image.
 */
export async function downloadBundle(latest: UpdateManifest, onProgress?: (percent: number) => void): Promise<BundleInfo> {
  const { bundles } = await CapacitorUpdater.list();
  const existing = bundles.find((b) => b.version === latest.version && (b.status === 'pending' || b.status === 'success'));
  let bundle = existing;
  if (!bundle) {
    const sub = onProgress
      ? await CapacitorUpdater.addListener('updaterEvent', (event) => {
          if (event.type === 'download') onProgress(event.data.percent);
        })
      : null;
    try {
      bundle = await CapacitorUpdater.download({
        url: latest.bundleUrl,
        version: latest.version,
        checksum: latest.checksum,
      });
    } finally {
      await sub?.remove();
    }
  }
  rememberNotes(latest);
  rememberPending({ id: bundle.id, version: latest.version });
  return bundle;
}

/** Restarts the app on the new bundle immediately. */
export async function applyBundleNow(bundle: BundleInfo): Promise<void> {
  await CapacitorUpdater.set({ id: bundle.id });
}

/**
 * At launch: switches to the bundle downloaded during a previous session, if any.
 * Returns true when the app is reloading on the new version.
 */
export async function applyPendingBundle(currentVersion = APP_VERSION): Promise<boolean> {
  if (!updatesSupported()) return false;
  const pending = readPending(currentVersion);
  if (!pending) return false;
  try {
    const { bundles } = await CapacitorUpdater.list();
    const bundle = bundles.find((b) => b.id === pending.id);
    if (!bundle || (bundle.status !== 'success' && bundle.status !== 'pending')) {
      clearPending();
      return false;
    }
    await CapacitorUpdater.set({ id: bundle.id });
    return true;
  } catch {
    clearPending();
    return false;
  }
}

/**
 * From the crash screen: back to the version shipped in the APK. The crashed version is not installed
 * again automatically (only from Settings → Check for updates).
 */
export async function resetToBuiltin(crashedVersion = APP_VERSION): Promise<void> {
  clearPending();
  writeStorage(SKIP_KEY, crashedVersion);
  if (updatesSupported()) await CapacitorUpdater.reset();
}

const LAST_VERSION_KEY = 'pp.lastVersion';
const NOTES_KEY = 'pp.update.notes';
const PENDING_KEY = 'pp.update.pending';
const SKIP_KEY = 'pp.update.skip';

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

export interface PendingBundle {
  id: string;
  version: string;
}

export function rememberPending(pending: PendingBundle): void {
  writeStorage(PENDING_KEY, JSON.stringify(pending));
}

/** The downloaded bundle still to install, if it is newer than the running version. */
export function readPending(currentVersion = APP_VERSION): PendingBundle | null {
  try {
    const pending = JSON.parse(readStorage(PENDING_KEY) || 'null') as PendingBundle | null;
    if (pending?.id && pending.version && compareVersions(pending.version, currentVersion) > 0) return pending;
  } catch {
    /* corrupted: dropped below */
  }
  clearPending();
  return null;
}

export function clearPending(): void {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    /* ignore */
  }
}

/** Remembers the release notes of a downloaded update, shown after it is installed. */
export function rememberNotes(latest: UpdateManifest): void {
  writeStorage(NOTES_KEY, JSON.stringify({ version: latest.version, notes: latest.notes }));
}

/** If this launch runs a newer version than the previous launch, returns it (once) with its notes. */
export function consumeJustUpdated(currentVersion = APP_VERSION): { version: string; notes: string } | null {
  try {
    const previous = localStorage.getItem(LAST_VERSION_KEY);
    localStorage.setItem(LAST_VERSION_KEY, currentVersion);
    if (!previous || compareVersions(currentVersion, previous) <= 0) return null;
    const saved = JSON.parse(localStorage.getItem(NOTES_KEY) || 'null') as { version: string; notes: string } | null;
    return { version: currentVersion, notes: saved?.version === currentVersion ? saved.notes : '' };
  } catch {
    return null;
  }
}

/** Last known automatic-check result, to avoid hammering GitHub at every launch. */
const LAST_CHECK_KEY = 'pp.update.lastCheck';
export function shouldAutoCheck(now = Date.now(), minIntervalMs = 30 * 60 * 1000): boolean {
  try {
    const last = Number(localStorage.getItem(LAST_CHECK_KEY) || 0);
    return now - last > minIntervalMs;
  } catch {
    return true;
  }
}
export function markChecked(now = Date.now()): void {
  try {
    localStorage.setItem(LAST_CHECK_KEY, String(now));
  } catch {
    /* ignore */
  }
}
