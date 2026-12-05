import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyPendingBundle,
  clearPending,
  compareVersions,
  consumeJustUpdated,
  decideUpdate,
  markChecked,
  readPending,
  rememberNotes,
  rememberPending,
  resetToBuiltin,
  shouldAutoCheck,
  validateManifest,
  type UpdateManifest,
} from '../../src/lib/updater';
import { UPDATE_MANIFEST_URL } from '../../src/version';

const CHECKSUM = 'a'.repeat(64);
const manifest = (patch: Partial<UpdateManifest> = {}): UpdateManifest => ({
  version: '1.2.0',
  bundleUrl: 'https://example.com/bundle.zip',
  checksum: CHECKSUM,
  minNativeVersion: '1.0.0',
  apkUrl: 'https://example.com/app.apk',
  notes: '',
  date: '',
  ...patch,
});

beforeEach(() => localStorage.clear());

describe('compareVersions', () => {
  it('orders semantic versions numerically', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('v2.0.0', '10.0.0')).toBeLessThan(0);
    expect(compareVersions('1.2', '1.2.0')).toBe(0);
    expect(compareVersions('1.2.3-beta', '1.2.3')).toBe(0);
  });
});

describe('validateManifest', () => {
  it('accepts a complete manifest, as object or JSON text', () => {
    expect(validateManifest(manifest()).version).toBe('1.2.0');
    expect(validateManifest(JSON.stringify(manifest())).checksum).toBe(CHECKSUM);
  });

  it('fills optional fields', () => {
    const m = validateManifest({ version: '1.0.1', bundleUrl: 'https://x/b.zip', checksum: CHECKSUM });
    expect(m.minNativeVersion).toBe('0.0.0');
    expect(m.notes).toBe('');
  });

  it('rejects missing or malformed checksums and fields', () => {
    expect(() => validateManifest({ version: '1.0.1', bundleUrl: 'https://x/b.zip' })).toThrow();
    expect(() => validateManifest(manifest({ checksum: 'abc' }))).toThrow();
    expect(() => validateManifest(manifest({ checksum: CHECKSUM.toUpperCase() }))).toThrow();
    expect(() => validateManifest(null)).toThrow();
  });
});

describe('decideUpdate', () => {
  it('is up to date when the published version is not newer', () => {
    expect(decideUpdate(manifest({ version: '1.0.0' }), '1.0.0', '1.0.0').status).toBe('up-to-date');
    expect(decideUpdate(manifest({ version: '0.9.0' }), '1.0.0', '1.0.0').status).toBe('up-to-date');
  });

  it('installs the web bundle when the APK is recent enough', () => {
    expect(decideUpdate(manifest(), '1.0.0', '1.0.0').status).toBe('bundle');
    expect(decideUpdate(manifest({ minNativeVersion: '1.1.0' }), '1.1.0', '1.1.0').status).toBe('bundle');
  });

  it('asks for a new APK when native code changed', () => {
    const check = decideUpdate(manifest({ version: '2.0.0', minNativeVersion: '2.0.0' }), '1.4.0', '1.0.0');
    expect(check).toMatchObject({ status: 'native', nativeVersion: '1.0.0' });
  });

  it('does not reinstall by itself a version that crashed', () => {
    expect(decideUpdate(manifest(), '1.0.0', '1.0.0', '1.2.0').status).toBe('up-to-date');
    expect(decideUpdate(manifest({ version: '1.2.1' }), '1.0.0', '1.0.0', '1.2.0').status).toBe('bundle');
  });
});

describe('pending bundle', () => {
  it('is kept only while newer than the running version', () => {
    rememberPending({ id: 'b1', version: '1.2.0' });
    expect(readPending('1.0.0')).toEqual({ id: 'b1', version: '1.2.0' });
    expect(readPending('1.2.0')).toBeNull(); // installed: forgotten
    expect(readPending('1.0.0')).toBeNull();
  });

  it('survives corrupted storage and can be cleared', () => {
    localStorage.setItem('pp.update.pending', '{oops');
    expect(readPending('1.0.0')).toBeNull();
    rememberPending({ id: 'b2', version: '9.0.0' });
    clearPending();
    expect(readPending('1.0.0')).toBeNull();
  });

  it('does nothing outside the Android app', async () => {
    rememberPending({ id: 'b3', version: '9.0.0' });
    expect(await applyPendingBundle('1.0.0')).toBe(false);
  });

  it('the crash screen forgets the pending bundle and skips the crashed version', async () => {
    rememberPending({ id: 'b4', version: '9.0.0' });
    await resetToBuiltin('1.3.0');
    expect(readPending('1.0.0')).toBeNull();
    expect(localStorage.getItem('pp.update.skip')).toBe('1.3.0');
  });
});

describe('release notes after an update', () => {
  it('shows the notes once, only after a version change', () => {
    expect(consumeJustUpdated('1.0.0')).toBeNull(); // first launch ever
    rememberNotes(manifest({ version: '1.1.0', notes: '• Nouveau' }));
    expect(consumeJustUpdated('1.1.0')).toEqual({ version: '1.1.0', notes: '• Nouveau' });
    expect(consumeJustUpdated('1.1.0')).toBeNull();
  });

  it('does not announce a rollback', () => {
    consumeJustUpdated('1.2.0');
    expect(consumeJustUpdated('1.1.0')).toBeNull();
  });
});

describe('automatic check throttle', () => {
  it('waits 30 minutes between automatic checks', () => {
    const now = 1_000_000_000;
    expect(shouldAutoCheck(now)).toBe(true);
    markChecked(now);
    expect(shouldAutoCheck(now + 10 * 60 * 1000)).toBe(false);
    expect(shouldAutoCheck(now + 31 * 60 * 1000)).toBe(true);
  });
});

it('reads the manifest of the latest GitHub release', () => {
  expect(UPDATE_MANIFEST_URL).toBe('https://github.com/Jeenius1121/Prompt/releases/latest/download/latest.json');
});
