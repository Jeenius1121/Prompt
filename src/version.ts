/** Version of this web bundle (from package.json, injected at build time). */
export const APP_VERSION: string = __APP_VERSION__;

/** GitHub repository that publishes releases (APK + OTA bundles). */
export const RELEASE_REPO = 'Jeenius1121/Prompt';

/** Manifest of the latest release, published by the GitHub Actions workflow. */
export const UPDATE_MANIFEST_URL = `https://github.com/${RELEASE_REPO}/releases/latest/download/latest.json`;

/** Page listing all releases (fallback for manual APK download). */
export const RELEASES_PAGE_URL = `https://github.com/${RELEASE_REPO}/releases/latest`;
