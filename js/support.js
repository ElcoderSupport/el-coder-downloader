/**
 * El_Coder Downloader — Documentation Support Hub Controller
 * Shares theme, language, and site-config.json seamlessly with index.html.
 */
(function () {
  "use strict";

  const I18N = window.EL_CODER_I18N || {};

  const state = {
    siteConfig: Object.assign({}, window.EL_CODER_DEFAULT_SITE_CONFIG || {}),
    lang: "en",
    theme: "light",
    isLangTransitioning: false,
  };

  function prefersReducedMotion() {
    return (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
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
    return browserLangs.some((l) => typeof l === "string" && l.toLowerCase().startsWith("ar"))
      ? "ar"
      : "en";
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
    return attr === "dark" ? "dark" : "light";
  }

  let themeTimer = null;

  function applyTheme(theme, animate, persist) {
    const normalized = theme === "dark" ? "dark" : "light";
    state.theme = normalized;
    const htmlEl = document.documentElement;

    if (animate && !prefersReducedMotion()) {
      htmlEl.classList.add("theme-transitioning");
      window.clearTimeout(themeTimer);
      themeTimer = window.setTimeout(() => htmlEl.classList.remove("theme-transitioning"), 220);
    }

    htmlEl.setAttribute("data-theme", normalized);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", normalized === "dark" ? "#0A0A0C" : "#F9F9FA");

    if (persist) {
      try {
        localStorage.setItem("el_coder_theme", normalized);
      } catch (_) {
        // ignore
      }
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

  function renderSupportDocLists() {
    const dict = I18N[state.lang] || I18N.en;
    const sup = dict.support || {};

    const androidStepsEl = document.getElementById("android-setup-steps");
    if (androidStepsEl && Array.isArray(sup.androidSteps)) {
      androidStepsEl.innerHTML = sup.androidSteps
        .map(
          (step, i) =>
            `<li><span class="doc-step-index" dir="ltr">${String(i + 1).padStart(2, "0")}</span><span>${escapeHtml(step)}</span></li>`
        )
        .join("");
    }

    const authPointsEl = document.getElementById("support-auth-points");
    if (authPointsEl && Array.isArray(sup.authPoints)) {
      authPointsEl.innerHTML = sup.authPoints
        .map((pt) => `<li>${escapeHtml(pt)}</li>`)
        .join("");
    }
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
      } catch (_) {
        // ignore
      }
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

    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      const val = getText(dict, el.dataset.i18nAria);
      if (typeof val === "string") el.setAttribute("aria-label", val);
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

    renderSupportDocLists();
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
        requestAnimationFrame(() => {
          htmlEl.classList.remove("is-lang-switching");
          state.isLangTransitioning = false;
        });
      });
    }, 110);
  }

  function renderSiteContactDetails() {
    const cfg = state.siteConfig;
    const tgHandle = cfg.telegramHandle || "@Drmino02";
    const tgUrl = cfg.telegramUrl || "https://t.me/Drmino02";
    const email = cfg.supportEmail || "elcoder.support@gmail.com";

    const tgHandleEl = document.getElementById("support-telegram-handle");
    const tgLinkEl = document.getElementById("support-telegram-link");
    const emailEl = document.getElementById("support-gmail-address");
    const emailLinkEl = document.getElementById("support-gmail-link");
    const footerTgLink = document.getElementById("footer-telegram-link");
    const footerTgHandle = document.getElementById("footer-telegram-handle");
    const footerEmail = document.getElementById("footer-email-link");

    if (tgHandleEl) tgHandleEl.textContent = tgHandle;
    if (tgLinkEl) tgLinkEl.href = tgUrl;
    if (emailEl) emailEl.textContent = email;
    if (emailLinkEl) emailLinkEl.href = `mailto:${email}`;
    if (footerTgLink) footerTgLink.href = tgUrl;
    if (footerTgHandle) footerTgHandle.textContent = tgHandle;
    if (footerEmail) {
      footerEmail.href = `mailto:${email}`;
      footerEmail.textContent = email;
    }
  }

  let toastTimer = null;

  function showToast(message) {
    const toast = document.getElementById("copy-toast");
    const toastText = document.getElementById("copy-toast-text");
    if (!toast || !toastText) return;
    toastText.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2600);
  }

  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // fall through
      }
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

  function initTocScrollSpy() {
    const sections = Array.from(document.querySelectorAll(".doc-section[id]"));
    const tocLinks = Array.from(document.querySelectorAll(".support-toc .toc-link[data-toc-target]"));
    if (!sections.length || !tocLinks.length || typeof window.IntersectionObserver !== "function") {
      return;
    }

    const setActive = (id) => {
      tocLinks.forEach((link) => {
        link.classList.toggle("is-active", link.dataset.tocTarget === id);
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) {
          setActive(visible[0].target.id);
        }
      },
      { rootMargin: "-90px 0px -65% 0px", threshold: 0 }
    );

    sections.forEach((sec) => observer.observe(sec));
  }

  function bindBrandIconFallbacks() {
    document.querySelectorAll("img[data-brand-icon]").forEach((img) => {
      const showFallback = () => {
        img.hidden = true;
        const sib = img.nextElementSibling;
        if (sib && sib.classList.contains("brand-icon-fallback")) sib.hidden = false;
      };
      img.addEventListener("error", showFallback);
      if (img.complete && img.naturalWidth === 0) showFallback();
    });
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

    const copyTemplateBtn = document.getElementById("copy-template-btn");
    if (copyTemplateBtn) {
      copyTemplateBtn.addEventListener("click", async () => {
        const dict = I18N[state.lang] || I18N.en;
        const tpl =
          (dict.support && dict.support.templateText) ||
          "OS (Windows / Android):\nApp Version:\nIssue Summary:";
        await copyText(tpl);
        showToast((dict.support && dict.support.copiedTemplate) || "Copied template");
      });
    }

    // Close mobile TOC after clicking an anchor
    const mobileToc = document.getElementById("support-toc-mobile");
    if (mobileToc) {
      mobileToc.querySelectorAll("a").forEach((a) => {
        a.addEventListener("click", () => {
          mobileToc.removeAttribute("open");
        });
      });
    }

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
  }

  async function init() {
    applyTheme(detectInitialTheme(), false, false);
    bindBrandIconFallbacks();
    bindInteractions();
    applyLanguageImmediate(detectInitialLanguage(), false);
    renderSiteContactDetails();
    initTocScrollSpy();

    if (typeof window.loadElCoderSiteConfig === "function") {
      state.siteConfig = await window.loadElCoderSiteConfig();
      renderSiteContactDetails();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
