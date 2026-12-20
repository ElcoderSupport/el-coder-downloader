/**
 * El_Coder Downloader — Minimal Support Page Controller
 * Syncs Dark/Light theme, EN/AR RTL/LTR language, site-config.json channels, and copy feedback.
 */
(function () {
  "use strict";

  const I18N = window.EL_CODER_I18N || {};

  const state = {
    siteConfig: Object.assign({}, window.EL_CODER_DEFAULT_SITE_CONFIG || {}),
    lang: "en",
    theme: "dark",
    isLangTransitioning: false,
  };

  function prefersReducedMotion() {
    return (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function getText(obj, path) {
    return path
      .split(".")
      .reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), obj);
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

    document.title = dict.meta.supportTitle || dict.meta.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && dict.meta.supportDescription) {
      metaDesc.setAttribute("content", dict.meta.supportDescription);
    }

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const val = getText(dict, el.dataset.i18n);
      if (typeof val === "string") el.textContent = val;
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

  function renderContactDetails() {
    const cfg = state.siteConfig;
    const tgHandle = cfg.telegramHandle || "@Drmino02";
    const tgUrl = cfg.telegramUrl || "https://t.me/Drmino02";
    const email = cfg.supportEmail || "elcoder.support@gmail.com";

    const tgHandleEl = document.getElementById("support-telegram-handle");
    const tgLinkEl = document.getElementById("support-telegram-link");
    const emailEl = document.getElementById("support-gmail-address");
    const emailLinkEl = document.getElementById("support-gmail-link");

    if (tgHandleEl) tgHandleEl.textContent = tgHandle;
    if (tgLinkEl) tgLinkEl.href = tgUrl;
    if (emailEl) emailEl.textContent = email;
    if (emailLinkEl) emailLinkEl.href = `mailto:${email}`;
  }

  let toastTimer = null;

  function showToast(message) {
    const toast = document.getElementById("copy-toast");
    const toastText = document.getElementById("copy-toast-text");
    if (!toast || !toastText) return;
    toastText.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
  }

  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {}
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      return true;
    } catch (_) {
      return false;
    }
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

    const copyTgBtn = document.getElementById("copy-telegram-btn");
    if (copyTgBtn) {
      copyTgBtn.addEventListener("click", async () => {
        const dict = I18N[state.lang] || I18N.en;
        const handle = state.siteConfig.telegramHandle || "@Drmino02";
        await copyText(handle);
        showToast(`${dict.support.copiedHandle} ${handle}`);
      });
    }

    const copyEmailBtn = document.getElementById("copy-gmail-btn");
    if (copyEmailBtn) {
      copyEmailBtn.addEventListener("click", async () => {
        const dict = I18N[state.lang] || I18N.en;
        const email = state.siteConfig.supportEmail || "elcoder.support@gmail.com";
        await copyText(email);
        showToast(`${dict.support.copiedEmail} ${email}`);
      });
    }
  }

  async function init() {
    applyTheme(detectInitialTheme(), false, false);
    bindBrandIconFallbacks();
    bindInteractions();
    applyLanguageImmediate(detectInitialLanguage(), false);
    renderContactDetails();

    if (typeof window.loadElCoderSiteConfig === "function") {
      state.siteConfig = await window.loadElCoderSiteConfig();
      renderContactDetails();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
