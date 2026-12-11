/**
 * El_Coder Downloader — Runtime Configuration & site-config.json Loader
 *
 * Built-in defaults mirror `site-config.json` exactly so local `file://` preview
 * and offline loads work cleanly with zero console errors.
 */
window.EL_CODER_DEFAULT_SITE_CONFIG = Object.freeze({
  githubOwner: "ElcoderSupport",
  githubRepo: "el-coder-downloader",
  supportEmail: "elcoder.support@gmail.com",
  telegramUrl: "https://t.me/Drmino02",
  telegramHandle: "@Drmino02",
  lightScreenshots: [],
});

window.EL_CODER_CONFIG = Object.freeze({
  siteConfigPath: "site-config.json",
  cacheKey: "el_coder_official_releases_v3",
  cacheTtlMs: 15 * 60 * 1000, // 15-minute client-side cache
  windowsAssetPattern: /\.exe$/i,
  windowsFallbackPattern: /\.(msi|zip)$/i,
  androidAssetPattern: /\.apk$/i,

  /**
   * Safe display defaults before the silent background release check completes.
   * Download URLs stay empty until resolved from the release endpoint or cache
   * (never pointing visitors to any external repository webpage).
   */
  fallbackReleases: {
    latestVersion: "v1.3",
    latestPublishedAt: "2026-12-10T00:00:00Z",
    latestNotes: "",
    windows: {
      version: "v1.3",
      sizeBytes: 50541363,
      sizeLabel: "48.2 MB",
      publishedAt: "2026-12-10T00:00:00Z",
      downloadUrl: "",
      notes: "",
      fileName: "",
      osRequirement: "Windows 10/11",
    },
    android: {
      version: "v1.0",
      sizeBytes: 29779558,
      sizeLabel: "28.4 MB",
      publishedAt: "2026-12-11T00:00:00Z",
      downloadUrl: "",
      notes: "",
      fileName: "",
      osRequirement: "Android 8.0+",
    },
  },
});

/**
 * Loads `site-config.json` cleanly when served over HTTP(S), falling back silently
 * to embedded defaults on `file://` or offline loads.
 */
window.loadElCoderSiteConfig = async function () {
  const defaults = Object.assign({}, window.EL_CODER_DEFAULT_SITE_CONFIG);
  if (window.location.protocol === "file:") {
    return defaults;
  }
  try {
    const res = await fetch(window.EL_CODER_CONFIG.siteConfigPath, { cache: "no-cache" });
    if (!res.ok) return defaults;
    const json = await res.json();
    if (!json || typeof json !== "object") return defaults;
    return Object.assign(defaults, json);
  } catch (_) {
    return defaults;
  }
};
