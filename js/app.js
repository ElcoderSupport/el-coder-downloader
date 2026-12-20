/**
 * El_Coder Downloader — Landing Page Controller
 * Wires site-config.json, live release fetching (with 15-min cache & zero GitHub branding),
 * OS-aware download CTAs, EN/AR RTL/LTR i18n, Dark/Light themes, FAQ accordion, and What's New modal.
 */
(function () {
  "use strict";

  const CONFIG = window.EL_CODER_CONFIG || {};
  const I18N = window.EL_CODER_I18N || {};

  const state = {
    siteConfig: Object.assign({}, window.EL_CODER_DEFAULT_SITE_CONFIG || {}),
    lang: "en",
    theme: "dark",
    detectedPlatform: "windows",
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
        },
        fb.android || {}
      ),
    };
  }

  /* --------------------------------------------------------------------------
   * 1. Detection Helpers
   * ----------------------------------------------------------------------- */
  function detectPlatform() {
    try {
      const override = (new URLSearchParams(window.location.search).get("os") || "").toLowerCase();
      if (override === "android" || override === "windows") return override;
    } catch (_) {}

    const uaPlatform =
      navigator.userAgentData && typeof navigator.userAgentData.platform === "string"
        ? navigator.userAgentData.platform.toLowerCase()
        : "";
    const ua = (navigator.userAgent || "").toLowerCase();
    if (uaPlatform.includes("android") || ua.includes("android")) return "android";
    if (uaPlatform.includes("win") || ua.includes("windows")) return "windows";
    if (/mobile|iphone|ipad/i.test(ua) && !ua.includes("windows")) return "android";
    return "windows";
  }

  function detectInitialLanguage() {
    try {
      const qLang = (new URLSearchParams(window.location.search).get("lang") || "").toLowerCase();
      if (qLang === "ar" || qLang === "en") return qLang;
      const saved = localStorage.getItem("el_coder_lang");
      if (saved === "ar" || saved === "en") return saved;
    } catch (_) {}

    const langs =
      Array.isArray(navigator.languages) && navigator.languages.length
        ? navigator.languages
        : [navigator.language || ""];
    return langs.some((l) => typeof l === "string" && l.toLowerCase().startsWith("ar"))
      ? "ar"
      : "en";
  }

  function detectInitialTheme() {
    try {
      const qTheme = (new URLSearchParams(window.location.search).get("theme") || "").toLowerCase();
      if (qTheme === "dark" || qTheme === "light") return qTheme;
      const saved = localStorage.getItem("el_coder_theme");
      if (saved === "dark" || saved === "light") return saved;
    } catch (_) {}
    const attr = document.documentElement.getAttribute("data-theme");
    return attr === "light" ? "light" : "dark";
  }

  /* --------------------------------------------------------------------------
   * 2. Theme Switching (Dark Default + Crisp Light Mode)
   * ----------------------------------------------------------------------- */
  let themeTimer = null;

  function applyTheme(theme, animate, persist) {
    const normalized = theme === "light" ? "light" : "dark";
    state.theme = normalized;
    const htmlEl = document.documentElement;

    if (animate && !prefersReducedMotion()) {
      htmlEl.classList.add("theme-transitioning");
      window.clearTimeout(themeTimer);
      themeTimer = window.setTimeout(() => htmlEl.classList.remove("theme-transitioning"), 240);
    }

    htmlEl.setAttribute("data-theme", normalized);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", normalized === "dark" ? "#0A0A0C" : "#FAFAFA");

    if (persist) {
      try {
        localStorage.setItem("el_coder_theme", normalized);
      } catch (_) {}
    }
    updateThemeToggleA11y();
  }

  function updateThemeToggleA11y() {
    const dict = I18N[state.lang] || I18N.en;
    const btn = document.getElementById("theme-toggle-btn");
    if (!btn) return;
    const isLight = state.theme === "light";
    btn.setAttribute("aria-pressed", String(isLight));
    btn.setAttribute("aria-label", isLight ? dict.nav.themeToDark : dict.nav.themeToLight);
  }

  /* --------------------------------------------------------------------------
   * 3. Formatting & Safe Markdown Rendering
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
    return path
      .split(".")
      .reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), obj);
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
        out.push(`<h3 dir="auto">${formatInline(line.replace(/^#{1,3}\s+/, ""))}</h3>`);
      } else if (/^[-*•]\s+/.test(line)) {
        if (!inList) {
          out.push("<ul>");
          inList = true;
        }
        out.push(`<li dir="auto">${formatInline(line.replace(/^[-*•]\s+/, ""))}</li>`);
      } else {
        if (inList) {
          out.push("</ul>");
          inList = false;
        }
        out.push(`<p dir="auto">${formatInline(line)}</p>`);
      }
    }
    if (inList) out.push("</ul>");
    return out.join("");
  }

  /* --------------------------------------------------------------------------
   * 4. Silent Release Fetcher (15-min Cache + Stale Fallback)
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
    } catch (_) {}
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

  function extractPlatformReleases(list) {
    let winRelease = null;
    let androidRelease = null;
    let newestStable = null;
    if (!Array.isArray(list)) return { newestStable, winRelease, androidRelease };

    for (const rel of list) {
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
      const fresh = readCache(cacheKey, ttlMs);
      if (fresh) {
        state.releases = mergeReleases(state.releases, fresh);
        state.releaseFetchFailed =
          !state.releases.windows.downloadUrl && !state.releases.android.downloadUrl;
        renderReleases();
        return;
      }
    }

    state.isCheckingReleases = true;
    updateRetryButtonState();

    try {
      const endpoint = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=10`;
      const res = await fetch(endpoint, { headers: { Accept: "application/vnd.github+json" } });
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
            (newestStable && typeof newestStable.body === "string" && newestStable.body.trim()) ||
            "",
          windows: winRelease || null,
          android: androidRelease || null,
        };
        state.releases = mergeReleases(state.releases, resolved);
        writeCache(cacheKey, resolved);
        state.releaseFetchFailed =
          !state.releases.windows.downloadUrl && !state.releases.android.downloadUrl;
      } else {
        const stale = readCache(cacheKey, Infinity);
        if (stale) {
          state.releases = mergeReleases(state.releases, stale);
          state.releaseFetchFailed =
            !state.releases.windows.downloadUrl && !state.releases.android.downloadUrl;
        } else {
          state.releaseFetchFailed = true;
        }
      }
    } catch (_) {
      const stale = readCache(cacheKey, Infinity);
      if (stale) {
        state.releases = mergeReleases(state.releases, stale);
        state.releaseFetchFailed =
          !state.releases.windows.downloadUrl && !state.releases.android.downloadUrl;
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
      ? dict.downloads.retryChecking
      : dict.downloads.retryBtn;
  }

  /* --------------------------------------------------------------------------
   * 5. Render Releases & Contact Details
   * ----------------------------------------------------------------------- */
  function setSlotText(slotName, value) {
    document.querySelectorAll(`[data-slot="${slotName}"]`).forEach((el) => {
      if (el.dataset.preserveDot === "true") {
        const node = el.querySelector(".slot-value");
        if (node) {
          node.textContent = value;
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

  function renderReleases() {
    const dict = I18N[state.lang] || I18N.en;
    const rel = state.releases;

    document.querySelectorAll('[data-slot="latest-version"]').forEach((el) => {
      el.textContent = rel.latestVersion;
    });

    const isAndroid = state.detectedPlatform === "android";
    const activeRel = isAndroid ? rel.android : rel.windows;

    const primaryBtn = document.getElementById("hero-primary-cta");
    const primaryLabel = document.getElementById("hero-primary-label");
    const secondaryLabel = document.getElementById("hero-secondary-label");
    const heroMeta = document.getElementById("hero-primary-meta");

    if (primaryBtn) {
      if (activeRel.downloadUrl) {
        primaryBtn.href = activeRel.downloadUrl;
        primaryBtn.setAttribute("rel", "noopener noreferrer");
        primaryBtn.dataset.ready = "true";
      } else {
        primaryBtn.href = "#download";
        primaryBtn.removeAttribute("rel");
        primaryBtn.dataset.ready = "false";
      }
    }
    if (primaryLabel) {
      primaryLabel.textContent = isAndroid ? dict.hero.ctaAndroid : dict.hero.ctaWindows;
    }
    if (secondaryLabel) {
      secondaryLabel.textContent = isAndroid ? dict.hero.altWindows : dict.hero.altAndroid;
    }
    if (heroMeta) {
      const sizeText = activeRel.sizeLabel || formatBytes(activeRel.sizeBytes);
      heroMeta.innerHTML =
        `<span dir="ltr">${escapeHtml(activeRel.version)}</span>` +
        `<span aria-hidden="true">·</span>` +
        `<span dir="ltr">${escapeHtml(sizeText)}</span>` +
        `<span aria-hidden="true">·</span>` +
        `<span>${escapeHtml(dict.hero.metaTail)}</span>`;
    }

    setSlotText("win-version", rel.windows.version);
    setSlotText("win-size", rel.windows.sizeLabel || formatBytes(rel.windows.sizeBytes));
    setSlotText("win-date", formatReleaseDate(rel.windows.publishedAt, state.lang));
    setDownloadLink("win-url", rel.windows.downloadUrl);

    setSlotText("android-version", rel.android.version);
    setSlotText("android-size", rel.android.sizeLabel || formatBytes(rel.android.sizeBytes));
    setSlotText("android-date", formatReleaseDate(rel.android.publishedAt, state.lang));
    setDownloadLink("android-url", rel.android.downloadUrl);

    const retryBar = document.getElementById("release-retry-bar");
    if (retryBar) retryBar.hidden = !state.releaseFetchFailed;

    const winCard = document.querySelector('[data-release-platform="windows"]');
    const andCard = document.querySelector('[data-release-platform="android"]');
    const winBadge = document.getElementById("win-recommended-badge");
    const andBadge = document.getElementById("android-recommended-badge");

    if (winCard && andCard) {
      winCard.classList.toggle("is-detected", !isAndroid);
      andCard.classList.toggle("is-detected", isAndroid);
    }
    if (winBadge && andBadge) {
      winBadge.hidden = isAndroid;
      andBadge.hidden = !isAndroid;
    }

    const modal = document.getElementById("changelog-modal");
    if (modal && !modal.hidden) renderChangelogContent();
  }

  function renderContactLinks() {
    const cfg = state.siteConfig;
    const tgLink = document.getElementById("home-telegram-link");
    const emailLink = document.getElementById("home-email-link");
    if (tgLink) {
      tgLink.href = cfg.telegramUrl || "https://t.me/Drmino02";
      tgLink.textContent = cfg.telegramHandle || "@Drmino02";
    }
    if (emailLink) {
      const email = cfg.supportEmail || "elcoder.support@gmail.com";
      emailLink.href = `mailto:${email}`;
      emailLink.textContent = email;
    }
  }

  /* --------------------------------------------------------------------------
   * 6. Bilingual i18n Switching (EN LTR <-> AR RTL)
   * ----------------------------------------------------------------------- */
  function applyLanguageImmediate(lang, persist) {
    const normalized = lang === "ar" ? "ar" : "en";
    state.lang = normalized;
    const dict = I18N[normalized];
    if (!dict) return;

    document.documentElement.lang = normalized;
    document.documentElement.dir = normalized === "ar" ? "rtl" : "ltr";

    if (persist) {
      try {
        localStorage.setItem("el_coder_lang", normalized);
      } catch (_) {}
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

    const authEl = document.getElementById("official-source-text");
    if (authEl && dict.downloads && dict.downloads.authHtml) {
      authEl.innerHTML = dict.downloads.authHtml;
    }

    const faqItems = (dict.faq && dict.faq.items) || [];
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
        htmlEl.classList.remove("is-lang-switching");
        state.isLangTransitioning = false;
      });
    }, 110);
  }

  /* --------------------------------------------------------------------------
   * 7. What's New Modal & FAQ Interactions
   * ----------------------------------------------------------------------- */
  function openModal(modalEl) {
    if (!modalEl) return;
    modalEl.hidden = false;
    document.body.classList.add("modal-open");
    requestAnimationFrame(() => modalEl.classList.add("is-open"));
  }

  function closeModal(modalEl, restoreFocus) {
    if (!modalEl || modalEl.hidden) return;
    modalEl.classList.remove("is-open");
    const finish = () => {
      modalEl.hidden = true;
      document.body.classList.remove("modal-open");
      if (restoreFocus && typeof restoreFocus.focus === "function") restoreFocus.focus();
    };
    if (prefersReducedMotion()) finish();
    else window.setTimeout(finish, 200);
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
    if (verEl) verEl.textContent = platRel.version || rel.latestVersion;
    if (dateEl) dateEl.textContent = formatReleaseDate(platRel.publishedAt || rel.latestPublishedAt, state.lang);

    const rawNotes = (platRel.notes && platRel.notes.trim()) || (plat === "windows" && rel.latestNotes) || "";
    if (bodyEl) {
      if (rawNotes) {
        bodyEl.innerHTML = renderSafeMarkdown(rawNotes);
      } else {
        const list = (dict.changelog.fallbackHighlights && dict.changelog.fallbackHighlights[plat]) || [];
        bodyEl.innerHTML = `<ul>${list.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
      }
    }
  }

  function openChangelog(platformHint) {
    state.changelogPlatform =
      platformHint === "windows" || platformHint === "android"
        ? platformHint
        : state.detectedPlatform;
    state.changelogLastFocus = document.activeElement;
    renderChangelogContent();
    const modal = document.getElementById("changelog-modal");
    openModal(modal);
    const closeBtn = modal && modal.querySelector(".modal-close-btn");
    if (closeBtn) closeBtn.focus();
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

  function bindBrandIconFallbacks() {
    document.querySelectorAll("img[data-brand-icon]").forEach((img) => {
      const showFallback = () => {
        img.hidden = true;
        const sib = img.nextElementSibling;
        if (sib && sib.classList.contains("brand-mark-fallback")) sib.hidden = false;
      };
      img.addEventListener("error", showFallback);
      if (img.complete && img.naturalWidth === 0) showFallback();
    });
  }

  function bindInteractions() {
    document.querySelectorAll(".lang-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchLanguageAnimated(state.lang === "en" ? "ar" : "en"));
    });

    const themeBtn = document.getElementById("theme-toggle-btn");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        applyTheme(state.theme === "dark" ? "light" : "dark", true, true);
      });
    }

    document.querySelectorAll("[data-download-action]").forEach((link) => {
      link.addEventListener("click", (e) => {
        if (link.dataset.ready !== "true") {
          e.preventDefault();
          const dl = document.getElementById("download");
          if (dl && link.dataset.downloadAction === "hero") {
            dl.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
          }
          loadOfficialReleases(true);
        }
      });
    });

    const retryBtn = document.getElementById("release-retry-btn");
    if (retryBtn) retryBtn.addEventListener("click", () => loadOfficialReleases(true));

    const smartAppLink = document.getElementById("smart-app-faq-jump");
    if (smartAppLink) {
      smartAppLink.addEventListener("click", (e) => {
        e.preventDefault();
        openFaqById("faq-item-2");
      });
    }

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
        if (el.dataset.closeModal === "changelog-modal") {
          closeModal(document.getElementById("changelog-modal"), state.changelogLastFocus);
        }
      });
    });

    document.querySelectorAll(".faq-trigger").forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const item = trigger.closest(".faq-item");
        if (!item) return;
        const isOpen = trigger.getAttribute("aria-expanded") === "true";
        trigger.setAttribute("aria-expanded", String(!isOpen));
        item.classList.toggle("is-open", !isOpen);
      });
    });

    const menuBtn = document.getElementById("mobile-menu-btn");
    const drawer = document.getElementById("mobile-nav-drawer");
    if (menuBtn && drawer) {
      const setOpen = (open) => {
        menuBtn.setAttribute("aria-expanded", String(open));
        menuBtn.classList.toggle("is-open", open);
        drawer.classList.toggle("is-open", open);
        drawer.setAttribute("aria-hidden", String(!open));
        document.body.classList.toggle("drawer-open", open);
      };
      menuBtn.addEventListener("click", () => setOpen(menuBtn.getAttribute("aria-expanded") !== "true"));
      drawer.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false)));
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && drawer.classList.contains("is-open")) {
          setOpen(false);
          menuBtn.focus();
        }
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const modal = document.getElementById("changelog-modal");
        if (modal && !modal.hidden) closeModal(modal, state.changelogLastFocus);
      }
    });

    const handleHash = () => {
      const hash = (window.location.hash || "").replace(/^#/, "");
      if (/^faq-item-\d+$/.test(hash)) openFaqById(hash);
    };
    window.addEventListener("hashchange", handleHash);
    if (/^#faq-item-\d+$/.test(window.location.hash || "")) {
      window.setTimeout(handleHash, 120);
    }
  }

  async function init() {
    state.detectedPlatform = detectPlatform();
    applyTheme(detectInitialTheme(), false, false);
    bindBrandIconFallbacks();
    bindInteractions();
    applyLanguageImmediate(detectInitialLanguage(), false);
    renderContactLinks();

    if (typeof window.loadElCoderSiteConfig === "function") {
      state.siteConfig = await window.loadElCoderSiteConfig();
      renderContactLinks();
    }
    loadOfficialReleases(false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
