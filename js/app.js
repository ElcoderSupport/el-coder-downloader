/**
 * El_Coder Downloader — Production Landing Page Controller
 *
 * - Loads `site-config.json` with built-in defaults
 * - Default Light theme + browser-language auto-detection (persisted in localStorage)
 * - Silent background release fetcher for `ElcoderSupport/el-coder-downloader`
 *   with 15-minute localStorage caching, universal/arm64-v8a APK selection, and zero GitHub branding
 * - Smooth AR/EN transitions, sliding pill indicators, scroll reveal, smooth 8-item FAQ, What's New modal
 * - Image Lightbox / Zoom intentionally disabled
 */
(function () {
  "use strict";

  const CONFIG = window.EL_CODER_CONFIG || {};
  const I18N = window.EL_CODER_I18N || {};

  const state = {
    siteConfig: Object.assign({}, window.EL_CODER_DEFAULT_SITE_CONFIG || {}),
    lang: "en",
    theme: "light",
    detectedPlatform: "windows",
    heroPlatform: "windows",
    showcasePlatform: "windows",
    showcaseTabIndex: 0,
    changelogPlatform: "windows",
    releases: cloneFallbackReleases(),
    releaseFetchFailed: false,
    isCheckingReleases: false,
    isLangTransitioning: false,
    changelogLastFocus: null,
  };

  function prefersReducedMotion() {
    return (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function cloneFallbackReleases() {
    const fb = CONFIG.fallbackReleases || {};
    return {
      latestVersion: fb.latestVersion || "v1.3",
      latestPublishedAt: fb.latestPublishedAt || "2026-12-10T00:00:00Z",
      latestNotes: fb.latestNotes || "",
      windows: Object.assign(
        {
          version: "v1.3",
          sizeBytes: 50541363,
          sizeLabel: "48.2 MB",
          publishedAt: "2026-12-10T00:00:00Z",
          downloadUrl: "",
          notes: "",
          osRequirement: "Windows 10/11",
        },
        fb.windows || {}
      ),
      android: Object.assign(
        {
          version: "v1.0",
          sizeBytes: 29779558,
          sizeLabel: "28.4 MB",
          publishedAt: "2026-12-11T00:00:00Z",
          downloadUrl: "",
          notes: "",
          osRequirement: "Android 8.0+",
        },
        fb.android || {}
      ),
    };
  }

  /* --------------------------------------------------------------------------
   * 1. OS, Language & Theme Detection
   * ----------------------------------------------------------------------- */
  function detectPlatform() {
    try {
      const params = new URLSearchParams(window.location.search);
      const override = (params.get("os") || "").toLowerCase();
      if (override === "android" || override === "windows") return override;
    } catch (_) {
      // ignore
    }

    const uaDataPlatform =
      navigator.userAgentData && typeof navigator.userAgentData.platform === "string"
        ? navigator.userAgentData.platform.toLowerCase()
        : "";
    const ua = (navigator.userAgent || "").toLowerCase();

    if (uaDataPlatform.includes("android") || ua.includes("android")) return "android";
    if (uaDataPlatform.includes("win") || ua.includes("windows")) return "windows";
    if (/mobile|iphone|ipad/i.test(ua) && !ua.includes("windows")) return "android";
    return "windows";
  }

  function detectInitialLanguage() {
    try {
      const params = new URLSearchParams(window.location.search);
      const qLang = (params.get("lang") || "").toLowerCase();
      if (qLang === "ar" || qLang === "en") return qLang;
      const saved = localStorage.getItem("el_coder_lang");
      if (saved === "ar" || saved === "en") return saved;
    } catch (_) {
      // ignore
    }

    const browserLangs =
      Array.isArray(navigator.languages) && navigator.languages.length
        ? navigator.languages
        : [navigator.language || ""];
    const hasArabic = browserLangs.some(
      (code) => typeof code === "string" && code.toLowerCase().startsWith("ar")
    );
    return hasArabic ? "ar" : "en";
  }

  function detectInitialTheme() {
    try {
      const params = new URLSearchParams(window.location.search);
      const qTheme = (params.get("theme") || "").toLowerCase();
      if (qTheme === "dark" || qTheme === "light") return qTheme;
      const saved = localStorage.getItem("el_coder_theme");
      if (saved === "dark" || saved === "light") return saved;
    } catch (_) {
      // ignore
    }
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "dark" || attr === "light") return attr;
    return "light";
  }

  /* --------------------------------------------------------------------------
   * 2. Theme Switcher (Default Light + Smooth 250ms Transition)
   * ----------------------------------------------------------------------- */
  let themeTransitionTimer = null;

  function applyTheme(theme, animate, persist) {
    const normalized = theme === "dark" ? "dark" : "light";
    state.theme = normalized;

    const htmlEl = document.documentElement;
    if (animate && !prefersReducedMotion()) {
      htmlEl.classList.add("theme-transitioning");
      window.clearTimeout(themeTransitionTimer);
      themeTransitionTimer = window.setTimeout(() => {
        htmlEl.classList.remove("theme-transitioning");
      }, 280);
    }

    htmlEl.setAttribute("data-theme", normalized);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", normalized === "dark" ? "#090B0E" : "#F8FAFC");
    }

    if (persist) {
      try {
        localStorage.setItem("el_coder_theme", normalized);
      } catch (_) {
        // ignore
      }
    }

    updateThemeToggleA11y();
    applyOptionalLightScreenshots();
  }

  function updateThemeToggleA11y() {
    const dict = I18N[state.lang] || I18N.en;
    const btn = document.getElementById("theme-toggle-btn");
    if (!btn) return;
    const isLight = state.theme === "light";
    btn.setAttribute("aria-pressed", String(isLight));
    btn.setAttribute("aria-label", isLight ? dict.nav.themeToDark : dict.nav.themeToLight);
  }

  /**
   * Resolves optional `*-light.jpg` screenshot variants when declared in `site-config.json`
   * (`lightScreenshots: ["desktop-main-light.jpg", ...]`), falling back silently to default `.jpg`
   * with zero 404 console errors.
   */
  function resolveScreenshotSrc(defaultSrc) {
    if (state.theme !== "light" || !defaultSrc) return defaultSrc;
    const list = state.siteConfig && state.siteConfig.lightScreenshots;
    if (!Array.isArray(list) || !list.length) return defaultSrc;
    const lightPath = defaultSrc.replace(/(\.[^.]+)$/, "-light$1");
    const lightName = lightPath.split("/").pop();
    if (list.includes(lightPath) || list.includes(lightName)) {
      return lightPath;
    }
    return defaultSrc;
  }

  function applyOptionalLightScreenshots() {
    document.querySelectorAll("img[data-base-src]").forEach((img) => {
      if (img.id === "showcase-image") return;
      const baseSrc = img.dataset.baseSrc;
      const desired = resolveScreenshotSrc(baseSrc);
      if (img.getAttribute("src") !== desired) {
        img.dataset.lightFallback = baseSrc;
        img.src = desired;
      }
    });
    const showcaseImg = document.getElementById("showcase-image");
    if (showcaseImg && showcaseImg.dataset.baseSrc) {
      const baseSrc = showcaseImg.dataset.baseSrc;
      const desired = resolveScreenshotSrc(baseSrc);
      if (showcaseImg.getAttribute("src") !== desired) {
        renderShowcase({ animatePlatform: false, animateSubtab: false });
      }
    }
  }

  /* --------------------------------------------------------------------------
   * 3. Formatting & Safe Markdown Helpers
   * ----------------------------------------------------------------------- */
  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "";
    const mb = bytes / (1024 * 1024);
    if (mb >= 100) return `${mb.toFixed(0)} MB`;
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function formatReleaseDate(isoString, lang) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "";
    try {
      return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
        month: "short",
        year: "numeric",
      }).format(date);
    } catch (_) {
      return isoString.slice(0, 10);
    }
  }

  function getText(obj, path) {
    return path.split(".").reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), obj);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderSafeMarkdown(mdText) {
    const lines = String(mdText || "").replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let inList = false;

    const formatInline = (raw) =>
      escapeHtml(raw)
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        if (inList) {
          out.push("</ul>");
          inList = false;
        }
        continue;
      }

      if (/^#{1,3}\s+/.test(line)) {
        if (inList) {
          out.push("</ul>");
          inList = false;
        }
        out.push(`<h3>${formatInline(line.replace(/^#{1,3}\s+/, ""))}</h3>`);
      } else if (/^[-*•]\s+/.test(line)) {
        if (!inList) {
          out.push("<ul>");
          inList = true;
        }
        out.push(`<li>${formatInline(line.replace(/^[-*•]\s+/, ""))}</li>`);
      } else {
        if (inList) {
          out.push("</ul>");
          inList = false;
        }
        out.push(`<p>${formatInline(line)}</p>`);
      }
    }

    if (inList) out.push("</ul>");
    return out.join("");
  }

  /* --------------------------------------------------------------------------
   * 4. Silent Background Release Fetcher (15-min Cache + Stale Cache Fallback)
   * ----------------------------------------------------------------------- */
  function getCacheKey(owner, repo) {
    return `${CONFIG.cacheKey || "el_coder_official_releases_v3"}:${owner}/${repo}`;
  }

  function readCache(cacheKey, maxAgeMs) {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.timestamp || !parsed.data) return null;
      if (Number.isFinite(maxAgeMs) && Date.now() - parsed.timestamp > maxAgeMs) return null;
      return parsed.data;
    } catch (_) {
      return null;
    }
  }

  function writeCache(cacheKey, data) {
    try {
      localStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), data }));
    } catch (_) {
      // ignore
    }
  }

  function pickBestWindowsAsset(assets) {
    const exePat = CONFIG.windowsAssetPattern || /\.exe$/i;
    const fallbackPat = CONFIG.windowsFallbackPattern || /\.(msi|zip)$/i;
    return (
      assets.find((a) => a && typeof a.name === "string" && exePat.test(a.name)) ||
      assets.find((a) => a && typeof a.name === "string" && fallbackPat.test(a.name)) ||
      null
    );
  }

  /**
   * Picks the best Android APK when a release contains multiple ABI splits:
   * Priority: universal -> arm64-v8a / arm64 -> arch-neutral APK -> first APK.
   */
  function pickBestAndroidApk(assets) {
    const apkPat = CONFIG.androidAssetPattern || /\.apk$/i;
    const apks = assets.filter((a) => a && typeof a.name === "string" && apkPat.test(a.name));
    if (!apks.length) return null;
    if (apks.length === 1) return apks[0];

    return (
      apks.find((a) => /universal/i.test(a.name)) ||
      apks.find((a) => /arm64[-_]?v8a|arm64/i.test(a.name)) ||
      apks.find((a) => !/(armeabi|x86_64|x86|v7a)/i.test(a.name)) ||
      apks[0]
    );
  }

  function extractPlatformReleases(releasesList) {
    let winRelease = null;
    let androidRelease = null;
    let newestStable = null;

    if (!Array.isArray(releasesList)) {
      return { newestStable, winRelease, androidRelease };
    }

    for (const rel of releasesList) {
      if (!rel || rel.draft || rel.prerelease) continue;
      if (!newestStable) newestStable = rel;

      const assets = Array.isArray(rel.assets) ? rel.assets : [];

      if (!winRelease) {
        const winAsset = pickBestWindowsAsset(assets);
        if (winAsset) {
          winRelease = {
            version: rel.tag_name || rel.name || "",
            sizeBytes: winAsset.size || 0,
            sizeLabel: formatBytes(winAsset.size || 0),
            publishedAt: rel.published_at || rel.created_at || "",
            downloadUrl: winAsset.browser_download_url || "",
            notes: typeof rel.body === "string" ? rel.body.trim() : "",
            fileName: winAsset.name || "",
          };
        }
      }

      if (!androidRelease) {
        const andAsset = pickBestAndroidApk(assets);
        if (andAsset) {
          androidRelease = {
            version: rel.tag_name || rel.name || "",
            sizeBytes: andAsset.size || 0,
            sizeLabel: formatBytes(andAsset.size || 0),
            publishedAt: rel.published_at || rel.created_at || "",
            downloadUrl: andAsset.browser_download_url || "",
            notes: typeof rel.body === "string" ? rel.body.trim() : "",
            fileName: andAsset.name || "",
          };
        }
      }

      if (winRelease && androidRelease) break;
    }

    return { newestStable, winRelease, androidRelease };
  }

  function mergeReleases(current, incoming) {
    const merged = {
      latestVersion: incoming.latestVersion || current.latestVersion,
      latestPublishedAt: incoming.latestPublishedAt || current.latestPublishedAt,
      latestNotes: incoming.latestNotes || current.latestNotes,
      windows: Object.assign({}, current.windows, incoming.windows || {}),
      android: Object.assign({}, current.android, incoming.android || {}),
    };
    if (merged.windows.sizeBytes && !merged.windows.sizeLabel) {
      merged.windows.sizeLabel = formatBytes(merged.windows.sizeBytes);
    }
    if (merged.android.sizeBytes && !merged.android.sizeLabel) {
      merged.android.sizeLabel = formatBytes(merged.android.sizeBytes);
    }
    return merged;
  }

  async function loadOfficialReleases(forceRefresh) {
    const owner = (state.siteConfig.githubOwner || "").trim();
    const repo = (state.siteConfig.githubRepo || "").trim();
    if (!owner || !repo) return;

    const cacheKey = getCacheKey(owner, repo);
    const ttlMs = Number(CONFIG.cacheTtlMs) || 15 * 60 * 1000;

    if (!forceRefresh) {
      const freshCached = readCache(cacheKey, ttlMs);
      if (freshCached) {
        state.releases = mergeReleases(state.releases, freshCached);
        state.releaseFetchFailed = !state.releases.windows.downloadUrl && !state.releases.android.downloadUrl;
        renderReleases();
        return;
      }
    }

    state.isCheckingReleases = true;
    updateRetryButtonState();

    try {
      const endpoint = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=10`;
      const res = await fetch(endpoint, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const list = await res.json();
      const { newestStable, winRelease, androidRelease } = extractPlatformReleases(list);

      if (winRelease || androidRelease || newestStable) {
        const resolved = {
          latestVersion:
            (newestStable && newestStable.tag_name) ||
            (winRelease && winRelease.version) ||
            (androidRelease && androidRelease.version) ||
            state.releases.latestVersion,
          latestPublishedAt:
            (newestStable && newestStable.published_at) || state.releases.latestPublishedAt,
          latestNotes:
            (newestStable && typeof newestStable.body === "string" && newestStable.body.trim()) || "",
          windows: winRelease || null,
          android: androidRelease || null,
        };
        state.releases = mergeReleases(state.releases, resolved);
        writeCache(cacheKey, resolved);
        state.releaseFetchFailed = !state.releases.windows.downloadUrl && !state.releases.android.downloadUrl;
      } else {
        // No releases published yet: try stale cache before showing retry fallback
        const stale = readCache(cacheKey, Infinity);
        if (stale) {
          state.releases = mergeReleases(state.releases, stale);
          state.releaseFetchFailed = !state.releases.windows.downloadUrl && !state.releases.android.downloadUrl;
        } else {
          state.releaseFetchFailed = true;
        }
      }
    } catch (_) {
      const stale = readCache(cacheKey, Infinity);
      if (stale) {
        state.releases = mergeReleases(state.releases, stale);
        state.releaseFetchFailed = !state.releases.windows.downloadUrl && !state.releases.android.downloadUrl;
      } else {
        state.releaseFetchFailed = true;
      }
    } finally {
      state.isCheckingReleases = false;
      updateRetryButtonState();
      renderReleases();
    }
  }

  function updateRetryButtonState() {
    const dict = I18N[state.lang] || I18N.en;
    const retryBtn = document.getElementById("release-retry-btn");
    if (!retryBtn) return;
    retryBtn.disabled = state.isCheckingReleases;
    retryBtn.textContent = state.isCheckingReleases
      ? dict.download.retryChecking
      : dict.download.retryBtn;
  }

  /* --------------------------------------------------------------------------
   * 5. Rendering: Hero OS-Aware CTA & Dual-Platform Release Cards
   * ----------------------------------------------------------------------- */
  function renderReleases() {
    const dict = I18N[state.lang] || I18N.en;
    const rel = state.releases;

    document.querySelectorAll('[data-slot="latest-version"]').forEach((el) => {
      el.textContent = rel.latestVersion;
    });

    const isAndroidHero = state.heroPlatform === "android";
    const activeRel = isAndroidHero ? rel.android : rel.windows;
    const reqLabel = isAndroidHero ? dict.hero.androidReq : dict.hero.windowsReq;

    const heroPrimaryBtn = document.getElementById("hero-primary-cta");
    const heroPrimaryLabel = document.getElementById("hero-primary-label");
    const heroPrimaryIconWin = document.getElementById("hero-icon-windows");
    const heroPrimaryIconAnd = document.getElementById("hero-icon-android");
    const heroMeta = document.getElementById("hero-primary-meta");

    const heroSwitchBtn = document.getElementById("hero-switch-platform");
    const heroSwitchLabel = document.getElementById("hero-switch-label");
    const heroSwitchIconWin = document.getElementById("hero-switch-icon-windows");
    const heroSwitchIconAnd = document.getElementById("hero-switch-icon-android");

    if (heroPrimaryBtn) {
      if (activeRel.downloadUrl) {
        heroPrimaryBtn.href = activeRel.downloadUrl;
        heroPrimaryBtn.setAttribute("rel", "noopener noreferrer");
        heroPrimaryBtn.dataset.ready = "true";
      } else {
        heroPrimaryBtn.href = "#download";
        heroPrimaryBtn.removeAttribute("rel");
        heroPrimaryBtn.dataset.ready = "false";
      }
    }
    if (heroPrimaryLabel) {
      heroPrimaryLabel.textContent = isAndroidHero ? dict.hero.ctaAndroid : dict.hero.ctaWindows;
    }
    if (heroPrimaryIconWin && heroPrimaryIconAnd) {
      heroPrimaryIconWin.toggleAttribute("hidden", isAndroidHero);
      heroPrimaryIconAnd.toggleAttribute("hidden", !isAndroidHero);
    }
    if (heroMeta) {
      const sizeText = activeRel.sizeLabel || formatBytes(activeRel.sizeBytes);
      heroMeta.innerHTML = `<span dir="ltr">${escapeHtml(activeRel.version)}</span> <span aria-hidden="true">•</span> <span dir="ltr">${escapeHtml(sizeText)}</span> <span aria-hidden="true">•</span> <span>${escapeHtml(reqLabel)}</span>`;
    }

    if (heroSwitchBtn && heroSwitchLabel) {
      heroSwitchLabel.textContent = isAndroidHero
        ? dict.hero.switchToWindows
        : dict.hero.switchToAndroid;
      heroSwitchBtn.dataset.targetPlatform = isAndroidHero ? "windows" : "android";
    }
    if (heroSwitchIconWin && heroSwitchIconAnd) {
      heroSwitchIconWin.toggleAttribute("hidden", !isAndroidHero);
      heroSwitchIconAnd.toggleAttribute("hidden", isAndroidHero);
    }

    const winDate = formatReleaseDate(rel.windows.publishedAt, state.lang);
    const andDate = formatReleaseDate(rel.android.publishedAt, state.lang);

    setSlotText("win-version", rel.windows.version);
    setSlotText("win-size", rel.windows.sizeLabel || formatBytes(rel.windows.sizeBytes));
    setSlotText("win-date", winDate);
    setDownloadLink("win-url", rel.windows.downloadUrl);

    setSlotText("android-version", rel.android.version);
    setSlotText("android-size", rel.android.sizeLabel || formatBytes(rel.android.sizeBytes));
    setSlotText("android-date", andDate);
    setDownloadLink("android-url", rel.android.downloadUrl);

    const retryBar = document.getElementById("release-retry-bar");
    if (retryBar) {
      retryBar.hidden = !state.releaseFetchFailed;
    }

    const winCard = document.querySelector('[data-release-platform="windows"]');
    const andCard = document.querySelector('[data-release-platform="android"]');
    const winBadge = document.getElementById("win-recommended-badge");
    const andBadge = document.getElementById("android-recommended-badge");

    if (winCard && andCard) {
      winCard.classList.toggle("is-detected", state.detectedPlatform === "windows");
      andCard.classList.toggle("is-detected", state.detectedPlatform === "android");
    }
    if (winBadge && andBadge) {
      winBadge.hidden = state.detectedPlatform !== "windows";
      andBadge.hidden = state.detectedPlatform !== "android";
    }

    const changelogModal = document.getElementById("changelog-modal");
    if (changelogModal && !changelogModal.hidden) {
      renderChangelogContent();
    }
  }

  function setSlotText(slotName, value) {
    document.querySelectorAll(`[data-slot="${slotName}"]`).forEach((el) => {
      if (el.dataset.preserveDot === "true") {
        const textNode = el.querySelector(".slot-value");
        if (textNode) {
          textNode.textContent = value;
          return;
        }
      }
      el.textContent = value;
    });
  }

  function setDownloadLink(slotName, url) {
    document.querySelectorAll(`[data-slot="${slotName}"]`).forEach((el) => {
      if (url && /^https?:\/\//i.test(url)) {
        el.href = url;
        el.setAttribute("rel", "noopener noreferrer");
        el.dataset.ready = "true";
      } else {
        el.href = "#download";
        el.removeAttribute("rel");
        el.dataset.ready = "false";
      }
    });
  }

  /* --------------------------------------------------------------------------
   * 6. Sliding Pill Indicators (Exact Geometry in Both LTR and RTL)
   * ----------------------------------------------------------------------- */
  function positionIndicator(container, indicator, activeEl, opts) {
    if (!container || !indicator || !activeEl) return;
    const options = opts || {};
    const containerRect = container.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();
    if (containerRect.width === 0 || activeRect.width === 0) return;

    const style = window.getComputedStyle(container);
    const borderLeft = parseFloat(style.borderLeftWidth) || 0;
    const borderTop = parseFloat(style.borderTopWidth) || 0;

    const x = Math.round((activeRect.left - containerRect.left - borderLeft) * 100) / 100;
    const y = Math.round((activeRect.top - containerRect.top - borderTop) * 100) / 100;
    const width = Math.round(activeRect.width * 100) / 100;
    const height = Math.round(activeRect.height * 100) / 100;

    if (options.instant) indicator.classList.add("no-pill-transition");

    indicator.style.width = `${width}px`;
    if (options.includeY) {
      indicator.style.height = `${height}px`;
      indicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    } else {
      indicator.style.transform = `translate3d(${x}px, 0, 0)`;
    }
    indicator.classList.add("is-ready");

    if (options.instant) {
      void indicator.offsetWidth;
      indicator.classList.remove("no-pill-transition");
    }
  }

  function updatePlatformPill(instant) {
    const container = document.getElementById("platform-switcher");
    const indicator = document.getElementById("platform-pill-indicator");
    const activeBtn = container && container.querySelector(".platform-switch-btn.is-active");
    positionIndicator(container, indicator, activeBtn, { instant: Boolean(instant), includeY: false });
  }

  function updateSubtabPill(instant) {
    const container = document.getElementById("showcase-tablist");
    const indicator = document.getElementById("subtab-pill-indicator");
    const activeBtn = container && container.querySelector(".screen-tab-btn.is-active");
    positionIndicator(container, indicator, activeBtn, { instant: Boolean(instant), includeY: true });
  }

  function syncAllSlidingPills(instant) {
    updatePlatformPill(instant);
    updateSubtabPill(instant);
  }

  /* --------------------------------------------------------------------------
   * 7. Interactive Interface Showcase (Background Preloading + Smooth Transitions)
   * ----------------------------------------------------------------------- */
  const showcasePreloadCache = new Map();
  let showcaseLoadSeq = 0;

  function preloadScreenshot(src) {
    if (!src) return Promise.resolve({ src, ok: false });
    const existing = showcasePreloadCache.get(src);
    if (existing && existing.status !== "error") return existing.promise;

    const preloader = new Image();
    preloader.decoding = "async";
    const entry = {
      img: preloader,
      status: "loading",
      promise: null,
    };

    entry.promise = new Promise((resolve) => {
      let settled = false;
      const settle = (ok) => {
        if (settled) return;
        settled = true;
        entry.status = ok ? "loaded" : "error";
        resolve({ src, ok });
      };

      const onLoad = () => {
        if (typeof preloader.decode === "function") {
          preloader.decode().then(
            () => settle(true),
            () => settle(true)
          );
        } else {
          settle(true);
        }
      };

      preloader.onload = onLoad;
      preloader.onerror = () => settle(false);
      preloader.src = src;

      if (preloader.complete && preloader.naturalWidth > 0) {
        entry.status = "loaded";
        onLoad();
      }
    });

    showcasePreloadCache.set(src, entry);
    return entry.promise;
  }

  function isScreenshotReady(src) {
    const entry = showcasePreloadCache.get(src);
    return Boolean(entry && entry.status === "loaded" && entry.img && entry.img.naturalWidth > 0);
  }

  function getAllShowcaseScreenshotUrls() {
    const dict = I18N.en || I18N[state.lang];
    const tabsByPlatform = (dict && dict.showcase && dict.showcase.tabs) || {};
    const urls = new Set();
    Object.keys(tabsByPlatform).forEach((plat) => {
      const list = tabsByPlatform[plat];
      if (!Array.isArray(list)) return;
      list.forEach((tab) => {
        if (tab && tab.src) {
          urls.add(resolveScreenshotSrc(tab.src));
        }
      });
    });
    return Array.from(urls);
  }

  function preloadPlatformScreenshots(platform) {
    const dict = I18N.en || I18N[state.lang];
    const list = (dict && dict.showcase && dict.showcase.tabs && dict.showcase.tabs[platform]) || [];
    list.forEach((tab) => {
      if (tab && tab.src) preloadScreenshot(resolveScreenshotSrc(tab.src));
    });
  }

  function scheduleIdleShowcasePreload() {
    const runPreload = () => {
      getAllShowcaseScreenshotUrls().forEach((url) => {
        preloadScreenshot(url);
      });
    };

    const enqueueIdle = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(runPreload, { timeout: 1500 });
      } else {
        window.setTimeout(runPreload, 200);
      }
    };

    if (document.readyState === "complete") {
      enqueueIdle();
    } else {
      window.addEventListener("load", enqueueIdle, { once: true });
    }
  }

  function replayShowcaseSlide(slideWrap, slideDir) {
    if (!slideWrap) return;
    slideWrap.classList.remove("anim-slide-from-right", "anim-slide-from-left");
    if (!slideDir || prefersReducedMotion()) return;
    const isRtl = state.lang === "ar";
    const enterFromRight = (slideDir > 0 && !isRtl) || (slideDir < 0 && isRtl);
    void slideWrap.offsetWidth;
    slideWrap.classList.add(enterFromRight ? "anim-slide-from-right" : "anim-slide-from-left");
  }

  function renderShowcase(options) {
    const opts = options || {};
    const dict = I18N[state.lang] || I18N.en;
    const platform = state.showcasePlatform;
    const tabs = dict.showcase.tabs[platform] || [];
    if (state.showcaseTabIndex >= tabs.length) state.showcaseTabIndex = 0;
    const activeTab = tabs[state.showcaseTabIndex] || tabs[0];

    document.querySelectorAll(".platform-switch-btn").forEach((btn) => {
      const active = btn.dataset.platform === platform;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    const tabList = document.getElementById("showcase-tablist");
    if (tabList) {
      let subIndicator = document.getElementById("subtab-pill-indicator");
      if (!subIndicator) {
        subIndicator = document.createElement("span");
        subIndicator.id = "subtab-pill-indicator";
        subIndicator.className = "subtab-pill-indicator";
        subIndicator.setAttribute("aria-hidden", "true");
      }

      tabList.querySelectorAll(".screen-tab-btn").forEach((b) => b.remove());
      if (!subIndicator.parentNode) tabList.appendChild(subIndicator);

      tabs.forEach((tab, idx) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "screen-tab-btn" + (idx === state.showcaseTabIndex ? " is-active" : "");
        button.setAttribute("role", "tab");
        button.setAttribute("aria-selected", String(idx === state.showcaseTabIndex));
        button.dataset.index = String(idx);
        button.textContent = tab.label;
        const warmTab = () => {
          if (tab && tab.src) preloadScreenshot(resolveScreenshotSrc(tab.src));
        };
        button.addEventListener("pointerenter", warmTab, { passive: true });
        button.addEventListener("focus", warmTab, { passive: true });
        button.addEventListener("click", () => {
          if (idx === state.showcaseTabIndex) return;
          const dir = idx > state.showcaseTabIndex ? 1 : -1;
          state.showcaseTabIndex = idx;
          renderShowcase({ slideDir: dir, animateSubtab: true });
        });
        tabList.appendChild(button);
      });
    }

    const stage = document.getElementById("showcase-stage");
    const slideWrap = document.getElementById("showcase-slide-wrapper");
    const shell = document.getElementById("showcase-image-shell");
    const img = document.getElementById("showcase-image");
    const fallback = document.getElementById("showcase-fallback");
    const fallbackPath = document.getElementById("showcase-fallback-path");
    const caption = document.getElementById("showcase-caption");
    const stageBadge = document.getElementById("showcase-stage-label");

    if (stage) {
      stage.classList.toggle("is-mobile-view", platform === "android");
      stage.classList.toggle("is-desktop-view", platform === "windows");
    }

    if (stageBadge && activeTab) {
      const platLabel =
        platform === "windows" ? dict.showcase.platformWindows : dict.showcase.platformAndroid;
      stageBadge.textContent = `${platLabel} • ${activeTab.label}`;
    }

    if (caption && activeTab) {
      caption.textContent = activeTab.caption;
    }

    if (img && activeTab) {
      const seq = ++showcaseLoadSeq;
      const desiredSrc = resolveScreenshotSrc(activeTab.src);
      const currentAttrSrc = img.getAttribute("src") || "";

      img.alt = activeTab.alt;
      img.dataset.baseSrc = activeTab.src;
      img.dataset.lightFallback = desiredSrc !== activeTab.src ? activeTab.src : "";

      const setLoadingUi = (loading) => {
        if (!shell) return;
        shell.classList.toggle("is-loading", loading);
        if (loading) shell.setAttribute("aria-busy", "true");
        else shell.removeAttribute("aria-busy");
      };

      const showErrorUi = () => {
        setLoadingUi(false);
        img.classList.remove("is-loaded");
        img.hidden = true;
        if (fallback) {
          fallback.hidden = false;
          if (fallbackPath) fallbackPath.textContent = activeTab.src;
        }
      };

      const commitLoadedImage = (loadedSrc, fromLoadingState) => {
        if (seq !== showcaseLoadSeq) return;
        if (fallback) fallback.hidden = true;
        img.hidden = false;
        const srcChanged = img.getAttribute("src") !== loadedSrc;
        if (srcChanged) {
          img.src = loadedSrc;
        }
        setLoadingUi(false);

        if (opts.slideDir && !prefersReducedMotion()) {
          img.classList.add("is-loaded");
          replayShowcaseSlide(slideWrap, opts.slideDir);
        } else if ((fromLoadingState || srcChanged) && !prefersReducedMotion()) {
          img.classList.remove("is-loaded");
          void img.offsetWidth;
          img.classList.add("is-loaded");
        } else {
          img.classList.add("is-loaded");
        }
      };

      // Fast path 0: exact same image is already displayed & decoded (e.g. language toggle)
      if (currentAttrSrc === desiredSrc && img.complete && img.naturalWidth > 0 && !img.hidden) {
        if (fallback) fallback.hidden = true;
        setLoadingUi(false);
        img.classList.add("is-loaded");
        if (opts.slideDir) replayShowcaseSlide(slideWrap, opts.slideDir);
      } else {
        const loadPromise = preloadScreenshot(desiredSrc);

        // Fast path 1: already preloaded in background or browser memory cache
        if (isScreenshotReady(desiredSrc)) {
          commitLoadedImage(desiredSrc, false);
        } else {
          // Slow/early-click path: immediately clear old screenshot & show subtle loading state
          if (fallback) fallback.hidden = true;
          if (slideWrap) {
            slideWrap.classList.remove("anim-slide-from-right", "anim-slide-from-left");
          }
          img.hidden = false;
          img.classList.remove("is-loaded");
          setLoadingUi(true);

          loadPromise.then((res) => {
            if (seq !== showcaseLoadSeq) return;
            if (res.ok) {
              commitLoadedImage(desiredSrc, true);
              return;
            }
            if (desiredSrc !== activeTab.src) {
              preloadScreenshot(activeTab.src).then((fbRes) => {
                if (seq !== showcaseLoadSeq) return;
                if (fbRes.ok) commitLoadedImage(activeTab.src, true);
                else showErrorUi();
              });
              return;
            }
            showErrorUi();
          });
        }
      }
    }

    requestAnimationFrame(() => {
      updatePlatformPill(!opts.animatePlatform);
      updateSubtabPill(!opts.animateSubtab);
    });
  }

  /* --------------------------------------------------------------------------
   * 8. Smooth Bilingual AR (RTL) <-> EN (LTR) Switching
   * ----------------------------------------------------------------------- */
  function applyLanguageImmediate(lang, persist) {
    const normalized = lang === "ar" ? "ar" : "en";
    state.lang = normalized;
    const dict = I18N[normalized];
    if (!dict) return;

    const htmlEl = document.documentElement;
    htmlEl.lang = normalized;
    htmlEl.dir = normalized === "ar" ? "rtl" : "ltr";

    if (persist) {
      try {
        localStorage.setItem("el_coder_lang", normalized);
      } catch (_) {
        // ignore
      }
    }

    document.title = dict.meta.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute("content", dict.meta.description);

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const val = getText(dict, el.dataset.i18n);
      if (typeof val === "string") el.textContent = val;
    });

    document.querySelectorAll("[data-i18n-alt]").forEach((el) => {
      const val = getText(dict, el.dataset.i18nAlt);
      if (typeof val === "string") el.setAttribute("alt", val);
    });

    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      const val = getText(dict, el.dataset.i18nAria);
      if (typeof val === "string") el.setAttribute("aria-label", val);
    });

    // Render trusted Authenticity Notice HTML with <mark class="key-highlight">
    const authTextEl = document.getElementById("official-source-text");
    if (authTextEl && dict.download && dict.download.authHtml) {
      authTextEl.innerHTML = dict.download.authHtml;
    }

    // Update all 8 FAQ items cleanly (preserving open state)
    const faqItems = dict.faq.items || [];
    document.querySelectorAll(".faq-item").forEach((item, idx) => {
      const entry = faqItems[idx];
      if (!entry) return;
      const qEl = item.querySelector(".faq-question-text");
      const aEl = item.querySelector(".faq-answer-text");
      if (qEl) qEl.textContent = entry.q;
      if (aEl) aEl.innerHTML = entry.aHtml || "";
    });

    document.querySelectorAll(".lang-toggle-btn").forEach((btn) => {
      btn.setAttribute("aria-label", dict.nav.langSwitchAria);
      const arSpan = btn.querySelector(".lang-opt-ar");
      const enSpan = btn.querySelector(".lang-opt-en");
      if (arSpan && enSpan) {
        arSpan.classList.toggle("is-current", normalized === "ar");
        enSpan.classList.toggle("is-current", normalized === "en");
      }
    });

    updateThemeToggleA11y();
    updateRetryButtonState();
    renderReleases();
    renderShowcase({ animatePlatform: false, animateSubtab: false });

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        syncAllSlidingPills(true);
      });
    });
  }

  function switchLanguageAnimated(nextLang) {
    if (state.isLangTransitioning) return;
    if (prefersReducedMotion()) {
      applyLanguageImmediate(nextLang, true);
      return;
    }

    state.isLangTransitioning = true;
    const htmlEl = document.documentElement;
    htmlEl.classList.add("is-lang-switching");

    window.setTimeout(() => {
      applyLanguageImmediate(nextLang, true);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          syncAllSlidingPills(true);
          htmlEl.classList.remove("is-lang-switching");
          state.isLangTransitioning = false;
        });
      });
    }, 125);
  }

  /* --------------------------------------------------------------------------
   * 9. Scroll Reveal & Sticky Glass Navbar
   * ----------------------------------------------------------------------- */
  function initScrollNavbar() {
    const navbar = document.getElementById("site-navbar");
    if (!navbar) return;
    const onScroll = () => navbar.classList.toggle("is-scrolled", window.scrollY > 12);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  function initScrollReveal() {
    const elements = Array.from(document.querySelectorAll(".reveal"));
    if (!elements.length) return;

    if (prefersReducedMotion() || typeof window.IntersectionObserver !== "function") {
      elements.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    document.documentElement.classList.add("js-reveal-ready");

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -36px 0px" }
    );

    const vh = window.innerHeight || 900;
    elements.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.95) {
        el.classList.add("is-visible");
      } else {
        observer.observe(el);
      }
    });
  }

  /* --------------------------------------------------------------------------
   * 10. What's New (Changelog) Modal — Zero GitHub Branding
   * ----------------------------------------------------------------------- */
  function openModalElement(modalEl) {
    if (!modalEl) return;
    modalEl.hidden = false;
    document.body.classList.add("modal-open");
    requestAnimationFrame(() => modalEl.classList.add("is-open"));
  }

  function closeModalElement(modalEl, restoreFocusEl) {
    if (!modalEl || modalEl.hidden) return;
    modalEl.classList.remove("is-open");
    const finish = () => {
      modalEl.hidden = true;
      document.body.classList.remove("modal-open");
      if (restoreFocusEl && typeof restoreFocusEl.focus === "function") {
        restoreFocusEl.focus();
      }
    };
    if (prefersReducedMotion()) finish();
    else window.setTimeout(finish, 220);
  }

  function renderChangelogContent() {
    const dict = I18N[state.lang] || I18N.en;
    const plat = state.changelogPlatform;
    const rel = state.releases;
    const platRel = plat === "android" ? rel.android : rel.windows;

    document.querySelectorAll(".changelog-tab-btn").forEach((btn) => {
      const active = btn.dataset.changelogPlatform === plat;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    const verEl = document.getElementById("changelog-version");
    const dateEl = document.getElementById("changelog-date");
    const bodyEl = document.getElementById("changelog-body");
    const sourceEl = document.getElementById("changelog-source");

    if (verEl) verEl.textContent = platRel.version || rel.latestVersion;
    if (dateEl) dateEl.textContent = formatReleaseDate(platRel.publishedAt || rel.latestPublishedAt, state.lang);
    if (sourceEl) sourceEl.textContent = dict.changelog.sourceOfficial;

    const rawNotes = (platRel.notes && platRel.notes.trim()) || (plat === "windows" && rel.latestNotes) || "";
    if (bodyEl) {
      if (rawNotes) {
        bodyEl.innerHTML = renderSafeMarkdown(rawNotes);
      } else {
        const highlights =
          (dict.changelog.fallbackHighlights && dict.changelog.fallbackHighlights[plat]) || [];
        bodyEl.innerHTML = `<ul>${highlights.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
      }
    }
  }

  function openChangelog(platformHint) {
    state.changelogPlatform =
      platformHint === "windows" || platformHint === "android"
        ? platformHint
        : state.heroPlatform;
    state.changelogLastFocus = document.activeElement;
    renderChangelogContent();
    const modal = document.getElementById("changelog-modal");
    openModalElement(modal);
    const closeBtn = modal && modal.querySelector(".modal-close-btn");
    if (closeBtn) closeBtn.focus();
  }

  function closeChangelog() {
    closeModalElement(document.getElementById("changelog-modal"), state.changelogLastFocus);
  }

  /* --------------------------------------------------------------------------
   * 11. Event Binding & Image Fallback Safety
   * ----------------------------------------------------------------------- */
  function bindImageFallbacks() {
    document.querySelectorAll("img[data-brand-icon]").forEach((img) => {
      const showFallback = () => {
        img.hidden = true;
        const sib = img.nextElementSibling;
        if (sib && sib.classList.contains("brand-icon-fallback")) sib.hidden = false;
      };
      img.addEventListener("error", showFallback);
      if (img.complete && img.naturalWidth === 0) showFallback();
    });

    document.querySelectorAll("img[data-fallback-target]").forEach((img) => {
      const targetId = img.dataset.fallbackTarget;
      const fallbackEl = targetId ? document.getElementById(targetId) : null;
      const onErr = () => {
        if (img.dataset.lightFallback) {
          const base = img.dataset.lightFallback;
          img.dataset.lightFallback = "";
          img.src = base;
          return;
        }
        img.hidden = true;
        if (fallbackEl) fallbackEl.hidden = false;
      };
      img.addEventListener("error", onErr);
      if (img.complete && img.naturalWidth === 0) onErr();
    });
  }

  function bindPillResizeObservers() {
    window.addEventListener("resize", () => syncAllSlidingPills(true), { passive: true });
    if (typeof window.ResizeObserver === "function") {
      const ro = new ResizeObserver(() => syncAllSlidingPills(true));
      const pSwitch = document.getElementById("platform-switcher");
      const sTabs = document.getElementById("showcase-tablist");
      if (pSwitch) ro.observe(pSwitch);
      if (sTabs) ro.observe(sTabs);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => syncAllSlidingPills(true));
    }
  }

  function openFaqById(id) {
    const item = document.getElementById(id);
    if (!item) return;
    const trigger = item.querySelector(".faq-trigger");
    if (trigger) trigger.setAttribute("aria-expanded", "true");
    item.classList.add("is-open", "is-attention");
    item.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
    window.setTimeout(() => item.classList.remove("is-attention"), 1400);
  }

  function bindInteractions() {
    document.querySelectorAll(".lang-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchLanguageAnimated(state.lang === "en" ? "ar" : "en");
      });
    });

    const themeBtn = document.getElementById("theme-toggle-btn");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        applyTheme(state.theme === "dark" ? "light" : "dark", true, true);
      });
    }

    const heroSwitchBtn = document.getElementById("hero-switch-platform");
    if (heroSwitchBtn) {
      heroSwitchBtn.addEventListener("click", () => {
        state.heroPlatform = state.heroPlatform === "windows" ? "android" : "windows";
        renderReleases();
      });
    }

    // Download buttons: if binary link isn't available yet, retry silently & surface retry bar
    document.querySelectorAll("[data-download-action]").forEach((link) => {
      link.addEventListener("click", (e) => {
        if (link.dataset.ready !== "true") {
          e.preventDefault();
          const dlSec = document.getElementById("download");
          if (dlSec && link.dataset.downloadAction === "hero") {
            dlSec.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
          }
          loadOfficialReleases(true);
        }
      });
    });

    const retryBtn = document.getElementById("release-retry-btn");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => loadOfficialReleases(true));
    }

    // Windows 11 Smart App Control link -> smoothly jump to & open FAQ #2
    const smartAppLink = document.getElementById("smart-app-faq-jump");
    if (smartAppLink) {
      smartAppLink.addEventListener("click", (e) => {
        e.preventDefault();
        openFaqById("faq-item-2");
      });
    }

    // Showcase Platform Switcher
    document.querySelectorAll(".platform-switch-btn").forEach((btn) => {
      const warmPlatform = () => {
        if (btn.dataset.platform) preloadPlatformScreenshots(btn.dataset.platform);
      };
      btn.addEventListener("pointerenter", warmPlatform, { passive: true });
      btn.addEventListener("focus", warmPlatform, { passive: true });
      btn.addEventListener("click", () => {
        const nextPlat = btn.dataset.platform;
        if (!nextPlat || nextPlat === state.showcasePlatform) return;
        const slideDir = nextPlat === "android" ? 1 : -1;
        state.showcasePlatform = nextPlat;
        state.showcaseTabIndex = 0;
        renderShowcase({ slideDir, animatePlatform: true, animateSubtab: false });
      });
    });

    // Keyboard arrow support on Showcase sub-tabs
    const tabList = document.getElementById("showcase-tablist");
    if (tabList) {
      tabList.addEventListener("keydown", (e) => {
        const dict = I18N[state.lang] || I18N.en;
        const tabs = dict.showcase.tabs[state.showcasePlatform] || [];
        if (!tabs.length) return;
        const isRtl = state.lang === "ar";
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          const delta =
            (e.key === "ArrowRight" && !isRtl) || (e.key === "ArrowLeft" && isRtl) ? 1 : -1;
          state.showcaseTabIndex = (state.showcaseTabIndex + delta + tabs.length) % tabs.length;
          renderShowcase({ slideDir: delta, animateSubtab: true });
          const activeBtn = tabList.querySelector(".screen-tab-btn.is-active");
          if (activeBtn) activeBtn.focus();
        }
      });
    }

    // What's New / Release Notes triggers
    document.querySelectorAll("[data-open-changelog]").forEach((btn) => {
      btn.addEventListener("click", () => openChangelog(btn.dataset.openChangelog));
    });

    document.querySelectorAll(".changelog-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.changelogPlatform = btn.dataset.changelogPlatform === "android" ? "android" : "windows";
        renderChangelogContent();
      });
    });

    document.querySelectorAll("[data-close-modal]").forEach((el) => {
      el.addEventListener("click", () => {
        if (el.dataset.closeModal === "changelog-modal") closeChangelog();
      });
    });

    // Smooth CSS Grid FAQ Accordion
    document.querySelectorAll(".faq-trigger").forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const item = trigger.closest(".faq-item");
        if (!item) return;
        const isOpen = trigger.getAttribute("aria-expanded") === "true";
        trigger.setAttribute("aria-expanded", String(!isOpen));
        item.classList.toggle("is-open", !isOpen);
      });
    });

    // Mobile Nav Drawer
    const menuBtn = document.getElementById("mobile-menu-btn");
    const mobileNav = document.getElementById("mobile-nav-drawer");
    if (menuBtn && mobileNav) {
      const setOpen = (open) => {
        menuBtn.setAttribute("aria-expanded", String(open));
        mobileNav.hidden = !open;
        menuBtn.classList.toggle("is-open", open);
      };
      menuBtn.addEventListener("click", () => setOpen(menuBtn.getAttribute("aria-expanded") !== "true"));
      mobileNav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false)));
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") setOpen(false);
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const cl = document.getElementById("changelog-modal");
        if (cl && !cl.hidden) closeChangelog();
      }
    });
  }

  /* --------------------------------------------------------------------------
   * 12. Boot
   * ----------------------------------------------------------------------- */
  async function init() {
    state.detectedPlatform = detectPlatform();
    state.heroPlatform = state.detectedPlatform;
    state.showcasePlatform = state.detectedPlatform;
    state.showcaseTabIndex = state.detectedPlatform === "windows" ? 1 : 0;

    applyTheme(detectInitialTheme(), false, false);
    bindImageFallbacks();
    bindInteractions();
    bindPillResizeObservers();
    initScrollNavbar();
    applyLanguageImmediate(detectInitialLanguage(), false);
    initScrollReveal();
    scheduleIdleShowcasePreload();

    // Load `site-config.json` (graceful fallback on file:// or offline), then silently fetch releases
    if (typeof window.loadElCoderSiteConfig === "function") {
      state.siteConfig = await window.loadElCoderSiteConfig();
      applyOptionalLightScreenshots();
      scheduleIdleShowcasePreload();
    }
    loadOfficialReleases(false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
