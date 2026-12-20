/*!
 * site.js: behaviour for the firm's one-page site (Hebrew, RTL).
 * Implements the "js/site.js" part of _source/dom-contract.md.
 * One IIFE, ES2019, no dependencies. Every feature is initialised in its own
 * try/catch and does nothing when its elements are missing.
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Strings                                                             */
  /* ------------------------------------------------------------------ */

  var STRINGS = {
    menuLabel: 'תפריט ראשי',
    menuClose: 'סגירה של התפריט',
    reelPause: 'השהיית הסרטונים',
    scrollerPrev: 'לפרויקטים הקודמים',
    scrollerNext: 'לפרויקטים הבאים',
    dialogClose: 'סגירה',
    mapTitle: 'מפת הגעה למשרד',
    projectsOne: 'פרויקט אחד',
    projectsMany: '{n} פרויקטים',
    projectsNone: 'לא נמצאו פרויקטים',
    errors: {
      nameRequired: 'נא למלא שם.',
      contactRequired: 'נא למלא טלפון או דוא״ל, כדי שנוכל לחזור אליכם.',
      phoneInvalid: 'מספר הטלפון אינו תקין.',
      emailInvalid: 'כתובת הדוא״ל אינה תקינה. לדוגמה: name@example.com',
      messageRequired: 'נא לכתוב כמה מילים על הפנייה.',
      messageShort: 'נא לכתוב כמה מילים על הפנייה (5 תווים לפחות).'
    },
    // Shown after a valid submit. We cannot know whether a mail program really opened,
    // so the message never claims that it did.
    formSuccess: 'אם תוכנת הדוא״ל נפתחה, נשאר רק לשלוח את ההודעה. אם לא נפתחה, אפשר להעתיק את הפנייה ולשלוח אותה אל {email}, או להתקשר למשרד.',
    formTruncated: 'ההודעה ארוכה ולכן קוצרה בטיוטת הדוא״ל. אפשר להשלים אותה שם לפני השליחה.',
    formNoAddress: 'לא ניתן לפתוח הודעת דוא״ל כרגע. אפשר ליצור איתנו קשר בטלפון.',
    formCopied: 'הפנייה הועתקה. אפשר להדביק אותה בהודעת דוא״ל חדשה אל {email}.',
    formCopyFailed: 'ההעתקה לא הצליחה. אפשר להתקשר למשרד או לכתוב ישירות אל {email}.',
    mailSubject: 'פנייה מהאתר: {topic}',
    mailTopicFallback: 'כללי',
    mailTruncatedMark: '[ההודעה קוצרה: אפשר להשלים כאן]',
    mailLabels: {
      name: 'שם',
      phone: 'טלפון',
      email: 'דוא״ל',
      topic: 'נושא',
      message: 'הודעה'
    }
  };

  /* ------------------------------------------------------------------ */
  /* Utilities                                                           */
  /* ------------------------------------------------------------------ */

  var doc = document;
  var html = doc.documentElement;
  var EPS = 2; // px tolerance for scroll end checks (sub-pixel layouts, zoom)
  var MAILTO_MAX = 2000; // longest mailto: URL we hand to the OS (Windows limits ~2048)
  var TEST = window.__SITE_JS_TEST__ || null; // opt-in test seam, unused in production

  function report(where, err) {
    if (window.console && console.error) console.error('[site.js] ' + where + ':', err);
  }

  function safe(where, fn) {
    try { fn(); } catch (err) { report(where, err); }
  }

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function closest(el, sel) { return el && el.closest ? el.closest(sel) : null; }

  function now() {
    return window.performance && typeof window.performance.now === 'function' ? window.performance.now() : Date.now();
  }

  function raf(fn) {
    return window.requestAnimationFrame ? window.requestAnimationFrame(fn) : window.setTimeout(fn, 16);
  }

  function cancelRaf(id) {
    if (window.cancelAnimationFrame) window.cancelAnimationFrame(id); else window.clearTimeout(id);
  }

  function rafThrottle(fn, where) {
    var queued = false;
    return function () {
      if (queued) return;
      queued = true;
      raf(function () {
        queued = false;
        safe(where || 'frame', fn);
      });
    };
  }

  /** matchMedia wrapper that tolerates a missing API and old addListener-only browsers. */
  function media(query) {
    var mql = window.matchMedia ? window.matchMedia(query) : null;
    return {
      matches: function () { return !!(mql && mql.matches); },
      onChange: function (fn) {
        if (!mql) return;
        var handler = function () { safe('media ' + query, function () { fn(mql.matches); }); };
        if (mql.addEventListener) mql.addEventListener('change', handler);
        else if (mql.addListener) mql.addListener(handler);
      }
    };
  }

  var reducedMotion = media('(prefers-reduced-motion: reduce)');

  function focusEl(el, preventScroll) {
    if (!el || typeof el.focus !== 'function') return;
    if (preventScroll) {
      try { el.focus({ preventScroll: true }); return; } catch (_) { /* old browsers */ }
    }
    el.focus();
  }

  var FOCUSABLE = 'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable=""], [contenteditable="true"]';

  function makeFocusable(el) {
    if (!el.matches(FOCUSABLE)) el.setAttribute('tabindex', '-1');
  }

  /**
   * Give an icon-only control an accessible name when the HTML forgot one
   * (empty, or only symbols such as "✕" / "→", which screen readers read badly).
   */
  var HAS_WORD = /[\p{L}\p{N}]/u;
  function ensureLabel(el, text) {
    if (!el) return;
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title')) return;
    if (HAS_WORD.test(el.textContent || '')) return;
    el.setAttribute('aria-label', text);
  }

  function decodeHash(href) {
    var id = href.slice(1);
    try { return decodeURIComponent(id); } catch (_) { return id; }
  }

  /** One shared passive scroll/resize listener, work batched into one animation frame. */
  var scrollSubscribers = [];
  var runScrollSubscribers = rafThrottle(function () {
    scrollSubscribers.forEach(function (fn) { safe('scroll subscriber', fn); });
  }, 'scroll');

  function onScrollFrame(fn) {
    scrollSubscribers.push(fn);
    if (scrollSubscribers.length === 1) {
      window.addEventListener('scroll', runScrollSubscribers, { passive: true });
      window.addEventListener('resize', runScrollSubscribers, { passive: true });
    }
  }

  // Dialogs that are being closed because the visitor followed an in-page link
  // inside them: focus goes to the link target, not back to the opener.
  var skipFocusReturn = typeof WeakSet === 'function' ? new WeakSet() : null;

  /* ------------------------------------------------------------------ */
  /* Header: scrolled state                                              */
  /* ------------------------------------------------------------------ */

  function initHeader() {
    var header = $('[data-header]');
    if (!header) return;
    var last = null;
    function update() {
      var scrolled = (window.scrollY || window.pageYOffset || 0) > 24;
      if (scrolled === last) return;
      last = scrolled;
      header.classList.toggle('is-scrolled', scrolled);
    }
    update();
    onScrollFrame(update);
  }

  /* ------------------------------------------------------------------ */
  /* Mobile navigation                                                   */
  /* ------------------------------------------------------------------ */

  function initNav() {
    var toggle = $('[data-nav-toggle]');
    var nav = $('[data-nav]');
    if (!toggle || !nav) return;
    var header = closest(toggle, '[data-header]');
    var open = false;

    ensureLabel(toggle, STRINGS.menuLabel);

    function inside(el) {
      return !!el && (toggle.contains(el) || nav.contains(el) || (!!header && header.contains(el)));
    }

    function setOpen(next, returnFocus) {
      open = !!next;
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      // The visible text changes to "סגירה" while open, so the name follows it.
      toggle.setAttribute('aria-label', open ? STRINGS.menuClose : STRINGS.menuLabel);
      html.classList.toggle('nav-open', open);
      if (!open && returnFocus) focusEl(toggle);
    }

    setOpen(false);

    toggle.addEventListener('click', function (e) {
      setOpen(!open);
      // Opened from the keyboard (detail 0): the toggle comes after the menu in the DOM,
      // so move focus to the first link; Tab then walks the menu in reading order.
      if (open && e.detail === 0) {
        var first = $('a[href]', nav);
        if (first) window.requestAnimationFrame(function () { if (open) focusEl(first); });
      }
    });

    doc.addEventListener('keydown', function (e) {
      if (!open || e.defaultPrevented) return;
      if (e.key === 'Escape' || e.key === 'Esc') setOpen(false, true);
    });

    // A link inside the menu was followed.
    nav.addEventListener('click', function (e) {
      if (open && closest(e.target, 'a[href]')) setOpen(false);
    });

    // Keyboard focus or a tap leaves the menu: close it (no trapping, no stranded overlay).
    (header || nav).addEventListener('focusout', function (e) {
      if (open && e.relatedTarget && !inside(e.relatedTarget)) setOpen(false);
    });
    doc.addEventListener(window.PointerEvent ? 'pointerdown' : 'mousedown', function (e) {
      if (open && !inside(e.target)) setOpen(false);
    });

    media('(min-width: 960px)').onChange(function (wide) {
      if (wide && open) setOpen(false);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Scroll spy                                                          */
  /* ------------------------------------------------------------------ */

  function initScrollSpy() {
    var nav = $('[data-nav]');
    if (!nav) return;
    var entries = [];
    $$('a[href^="#"]', nav).forEach(function (a) {
      var href = a.getAttribute('href');
      if (href.length < 2) return;
      var target = doc.getElementById(decodeHash(href));
      if (target) entries.push({ link: a, target: target });
    });
    if (!entries.length) return;

    var header = $('[data-header]');
    var current;

    function update() {
      var vh = window.innerHeight || html.clientHeight;
      var top = 0;
      if (header) top = clamp(header.getBoundingClientRect().bottom, 0, vh / 2);
      var atBottom = (window.scrollY || window.pageYOffset || 0) + vh >= html.scrollHeight - EPS;

      var best = null;
      var bestScore = 0;
      entries.forEach(function (en) {
        var r = en.target.getBoundingClientRect();
        var visible = Math.min(r.bottom, vh) - Math.max(r.top, top);
        if (visible <= 0) return;
        // A section that only peeks in from below (its top is still under the middle of the
        // viewport) is not the current one: in the hero, no link is marked.
        if (!atBottom && r.top > top + (vh - top) / 2) return;
        // At the very bottom the last (lowest) visible section wins, however short it is.
        var score = atBottom ? r.top + 1e6 : visible;
        if (score > bestScore + 0.5) { best = en.target; bestScore = score; }
      });

      if (best === current) return;
      current = best;
      entries.forEach(function (en) {
        if (en.target === best) en.link.setAttribute('aria-current', 'true');
        else en.link.removeAttribute('aria-current');
      });
    }

    update();
    onScrollFrame(update);
    window.addEventListener('load', update);
  }

  /* ------------------------------------------------------------------ */
  /* Focus follows in-page links                                         */
  /* ------------------------------------------------------------------ */

  function initInPageLinks() {
    doc.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = closest(e.target, 'a[href]');
      if (!a) return;
      var href = a.getAttribute('href');
      if (href.charAt(0) !== '#' || href.length < 2) return;
      var target = doc.getElementById(decodeHash(href));
      if (!target) return;

      // A link inside an open modal (e.g. "contact us" in a bio): close it first,
      // otherwise the target is inert and cannot take focus.
      var dlg = closest(a, 'dialog');
      if (dlg && dlg.open) {
        if (skipFocusReturn) skipFocusReturn.add(dlg);
        closeDialog(dlg);
      }

      // Let the browser perform its (CSS smooth) fragment scroll, then move focus
      // without scrolling so the animation is not interrupted.
      window.setTimeout(function () {
        if (e.defaultPrevented) return;
        makeFocusable(target);
        focusEl(target, true);
      }, 0);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Practice-area reel                                                  */
  /* ------------------------------------------------------------------ */

  function initReels() {
    $$('[data-reel]').forEach(function (el) { safe('reel', function () { initReel(el); }); });
  }

  function parseInterval(value) {
    var ms = parseInt(value, 10);
    return isFinite(ms) && ms >= 1000 ? ms : 7000;
  }

  function saveData() {
    var c = navigator.connection;
    return !!(c && c.saveData);
  }

  function initReel(root) {
    var tabs = $$('[data-reel-tab]', root);
    var n = tabs.length;
    if (!n) return;
    var tablist = $('[data-reel-tabs]', root);
    var clips = $$('[data-reel-clip]', root);
    var panels = $$('[data-reel-panel]', root);
    var toggle = $('[data-reel-toggle]', root);
    var bars = tabs.map(function (t) { return $('[data-reel-progress]', t); });
    var interval = parseInterval(root.getAttribute('data-reel-interval'));
    var noSet = function () { return { has: function () { return false; }, add: function () {}, 'delete': function () {} }; };
    var failed = typeof WeakSet === 'function' ? new WeakSet() : noSet();
    var retried = typeof WeakSet === 'function' ? new WeakSet() : noSet();
    var hasIO = 'IntersectionObserver' in window;

    var s = {
      index: 0,
      elapsed: 0,        // ms accumulated on the current tab while running
      since: null,       // now() when the current running stretch began, null while stopped
      frame: null,       // pending animation frame id
      userPaused: reducedMotion.matches(),
      userChose: false,  // the visitor used the toggle (wins over a later motion-preference "no-preference")
      inView: !hasIO,    // >= 40% of the section visible
      onScreen: !hasIO,  // any part visible (clips may play)
      pageVisible: !doc.hidden,
      hover: false,      // pointer over the tablist or panels
      focusInside: false // focus inside the tablist (or a panel)
    };

    var preloadTimer = null;
    var preloadIdle = null;

    function canAdvance() {
      return n > 1 && s.inView && s.pageVisible && !s.userPaused && !s.hover && !s.focusInside;
    }

    function clipShouldPlay() {
      return s.onScreen && s.pageVisible && !s.userPaused;
    }

    function setProgress(i, p) {
      if (bars[i]) bars[i].style.setProperty('--p', String(Math.round(clamp(p, 0, 1) * 10000) / 10000));
    }

    /* ---- timer: elapsed time that survives pauses; one reconciler, one frame loop ---- */

    function reconcile() {
      var t = now();
      var run = canAdvance();
      if (run && s.since === null) {
        s.since = t;
        startLoop();
      } else if (!run && s.since !== null) {
        s.elapsed = Math.min(interval, s.elapsed + Math.max(0, t - s.since));
        s.since = null;
        stopLoop();
        setProgress(s.index, s.elapsed / interval);
      }
    }

    function startLoop() {
      if (s.frame === null) s.frame = raf(tick);
    }

    function stopLoop() {
      if (s.frame !== null) { cancelRaf(s.frame); s.frame = null; }
    }

    function tick() {
      s.frame = null;
      if (s.since === null) return;
      var total = s.elapsed + Math.max(0, now() - s.since);
      if (total >= interval) activate((s.index + 1) % n);
      else setProgress(s.index, total / interval);
      if (s.since !== null) startLoop();
    }

    /* ---- clips ---- */

    function hasMedia(clip) {
      return clip.hasAttribute('src') || !!clip.querySelector('source[src]');
    }

    function ensureSrc(clip) {
      if (clip.hasAttribute('src')) return;
      var src = clip.getAttribute('data-src');
      if (src) clip.setAttribute('src', src);
    }

    function pauseClip(clip) {
      try { if (!clip.paused) clip.pause(); } catch (_) { /* ignore */ }
    }

    function playClip(clip) {
      if (failed.has(clip)) return;
      ensureSrc(clip);
      if (!hasMedia(clip) || !clip.paused) return;
      clip.muted = true;
      var p;
      try { p = clip.play(); } catch (err) { failed.add(clip); return; }
      if (p && typeof p.then === 'function') {
        p.then(function () {
          // The visitor may have switched tabs or paused while the clip was starting.
          if (clips[s.index] !== clip || !clipShouldPlay()) pauseClip(clip);
        }, function (err) {
          // AbortError (pause() raced play()) and NotAllowedError (autoplay blocked,
          // e.g. low-power mode) are expected: the poster simply stays.
          if (err && err.name === 'NotSupportedError') failed.add(clip);
        });
      }
    }

    function syncClips() {
      clips.forEach(function (clip, j) { if (j !== s.index) pauseClip(clip); });
      var clip = clips[s.index];
      if (!clip) return;
      if (clipShouldPlay()) playClip(clip); else pauseClip(clip);
    }

    function cancelPreload() {
      if (preloadTimer !== null) { window.clearTimeout(preloadTimer); preloadTimer = null; }
      if (preloadIdle !== null && window.cancelIdleCallback) window.cancelIdleCallback(preloadIdle);
      preloadIdle = null;
    }

    function schedulePreload() {
      cancelPreload();
      if (n < 2 || s.userPaused || saveData()) return;
      var next = clips[(s.index + 1) % n];
      if (!next || next === clips[s.index] || next.hasAttribute('src') || !next.getAttribute('data-src')) return;
      preloadTimer = window.setTimeout(function () {
        preloadTimer = null;
        var run = function () {
          preloadIdle = null;
          if (!clipShouldPlay() || next.hasAttribute('src') || clips[(s.index + 1) % n] !== next) return;
          next.preload = 'auto';
          ensureSrc(next);
        };
        if (window.requestIdleCallback) preloadIdle = window.requestIdleCallback(run, { timeout: 3000 });
        else run();
      }, 1200);
    }

    clips.forEach(function (clip) {
      clip.addEventListener('error', function () { failed.add(clip); });
      // Preload the next clip only once the current one is actually playing.
      clip.addEventListener('playing', function () { if (clip === clips[s.index]) schedulePreload(); });
    });

    /* ---- activation ---- */

    function activate(i, opts) {
      opts = opts || {};
      s.index = i;
      tabs.forEach(function (tab, j) {
        var on = j === i;
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.setAttribute('tabindex', on ? '0' : '-1');
        tab.classList.toggle('is-active', on);
        setProgress(j, 0);
      });
      panels.forEach(function (panel, j) {
        var on = j === i;
        panel.classList.toggle('is-active', on);
        panel.hidden = !on;
      });
      clips.forEach(function (clip, j) {
        clip.classList.toggle('is-active', j === i);
        if (j !== i) pauseClip(clip);
      });

      // Restart the timer for the new tab.
      s.elapsed = 0;
      if (s.since !== null) s.since = now();

      var clip = clips[i];
      // A clip that failed once (for example a dropped connection) gets one more try
      // the next time its tab is opened.
      if (clip && failed.has(clip) && !retried.has(clip)) {
        retried.add(clip);
        failed.delete(clip);
        try { if (clip.hasAttribute('src')) clip.load(); } catch (_) { /* ignore */ }
      }
      if (clip && clip.readyState > 0) {
        try { clip.currentTime = 0; } catch (_) { /* ignore */ }
      }
      cancelPreload();
      syncClips();
      if (opts.focus) focusEl(tabs[i]);
      reconcile();
    }

    /* ---- pause toggle ---- */

    function renderToggle() {
      root.setAttribute('data-state', s.userPaused ? 'paused' : 'playing');
      if (!toggle) return;
      // One pattern only: a constant name ("השהיית הסרטונים") and aria-pressed for the state.
      toggle.setAttribute('aria-pressed', s.userPaused ? 'true' : 'false');
      ensureLabel(toggle, STRINGS.reelPause);
    }

    function setUserPaused(paused) {
      s.userPaused = paused;
      renderToggle();
      if (paused) cancelPreload();
      reconcile();
      syncClips();
    }

    if (toggle) {
      toggle.addEventListener('click', function () {
        s.userChose = true;
        setUserPaused(!s.userPaused);
      });
    }

    reducedMotion.onChange(function (reduce) {
      if (reduce) {
        s.userChose = false;
        setUserPaused(true);
      } else if (!s.userChose) {
        setUserPaused(false);
      }
    });

    /* ---- tabs: click + keyboard ---- */

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { activate(i); });
    });

    (tablist || root).addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var tab = closest(e.target, '[data-reel-tab]');
      var cur = tabs.indexOf(tab);
      if (cur < 0) return;
      var next;
      switch (e.key) {
        case 'ArrowDown': case 'ArrowLeft': case 'Down': case 'Left': next = (cur + 1) % n; break;
        case 'ArrowUp': case 'ArrowRight': case 'Up': case 'Right': next = (cur - 1 + n) % n; break;
        case 'Home': next = 0; break;
        case 'End': next = n - 1; break;
        default: return;
      }
      e.preventDefault();
      s.focusInside = true;
      activate(next, { focus: true });
    });

    /* ---- pause conditions: hover, focus, page visibility, section in view ---- */

    var ZONE = '[data-reel-tabs], [data-reel-tab], [data-reel-panel]';
    function inZone(el) { return !!closest(el, ZONE) && root.contains(el); }

    function setFlag(name, value) {
      if (s[name] === value) return;
      s[name] = value;
      reconcile();
    }

    var pe = !!window.PointerEvent;
    root.addEventListener(pe ? 'pointerover' : 'mouseover', function (e) {
      if (e.pointerType === 'touch') return; // a tap must not freeze the reel
      setFlag('hover', inZone(e.target));
    });
    root.addEventListener(pe ? 'pointerleave' : 'mouseleave', function () { setFlag('hover', false); });

    root.addEventListener('focusin', function (e) { setFlag('focusInside', inZone(e.target)); });
    root.addEventListener('focusout', function (e) {
      var to = e.relatedTarget;
      if (!to || !root.contains(to)) setFlag('focusInside', false);
    });

    doc.addEventListener('visibilitychange', function () {
      s.pageVisible = !doc.hidden;
      reconcile();
      syncClips();
    });

    if (hasIO) {
      var thresholds = [];
      for (var k = 0; k <= 20; k++) thresholds.push(k / 20);
      var io = new IntersectionObserver(function (list) {
        var entry = list[list.length - 1];
        var vh = (entry.rootBounds && entry.rootBounds.height) || window.innerHeight || 0;
        var h = entry.boundingClientRect.height;
        // 40% of the section; for a section taller than 2.25 viewports (which can never
        // be 40% visible) "fills 90% of the viewport" counts instead.
        var need = Math.min(0.4 * h, 0.9 * vh);
        s.onScreen = entry.isIntersecting;
        s.inView = entry.isIntersecting && entry.intersectionRect.height >= need - 1;
        reconcile();
        syncClips();
      }, { threshold: thresholds });
      io.observe(root);
    }

    /* ---- start ---- */

    var initial = -1;
    tabs.forEach(function (t, i) { if (initial < 0 && t.getAttribute('aria-selected') === 'true') initial = i; });
    renderToggle();
    activate(initial < 0 ? 0 : initial);
  }

  /* ------------------------------------------------------------------ */
  /* Horizontal scroller (RTL aware)                                     */
  /* ------------------------------------------------------------------ */

  var rtlScrollType = null;

  /**
   * How this browser reports scrollLeft in an RTL scroller:
   * "negative" (current spec: 0 at start, negative toward the end),
   * "reverse" (old IE/Edge: 0 at start, positive), "default" (old WebKit/Blink: max at start).
   */
  function getRtlScrollType() {
    if (rtlScrollType) return rtlScrollType;
    rtlScrollType = 'negative';
    if (!doc.body) return rtlScrollType;
    var outer = doc.createElement('div');
    var inner = doc.createElement('div');
    outer.setAttribute('dir', 'rtl');
    outer.setAttribute('aria-hidden', 'true');
    outer.style.cssText = 'position:absolute;top:-9999px;left:0;width:4px;height:4px;overflow:scroll;visibility:hidden;';
    inner.style.cssText = 'width:8px;height:1px;';
    outer.appendChild(inner);
    doc.body.appendChild(outer);
    if (outer.scrollWidth <= outer.clientWidth) {
      // No layout available (e.g. body hidden): keep the standard behaviour.
    } else if (outer.scrollLeft > 0) {
      rtlScrollType = 'default';
    } else {
      outer.scrollLeft = 1;
      rtlScrollType = outer.scrollLeft > 0 ? 'reverse' : 'negative';
    }
    doc.body.removeChild(outer);
    return rtlScrollType;
  }

  /** Physical scrollLeft -> logical position (0 = start, max = end), clamped. */
  function normalizeScroll(scrollLeft, max, rtl, type) {
    var pos;
    if (!rtl) pos = scrollLeft;
    else if (type === 'default') pos = max - scrollLeft;
    else if (type === 'reverse') pos = scrollLeft;
    else pos = -scrollLeft;
    return clamp(pos, 0, max);
  }

  /** Logical position -> physical scrollLeft. */
  function denormalizeScroll(pos, max, rtl, type) {
    pos = clamp(pos, 0, max);
    if (!rtl) return pos;
    if (type === 'default') return max - pos;
    if (type === 'reverse') return pos;
    return pos === 0 ? 0 : -pos;
  }

  var scrollers = typeof WeakMap === 'function' ? new WeakMap() : null;

  function getScroller(el) {
    if (!scrollers) return createScroller(el);
    if (!scrollers.has(el)) scrollers.set(el, createScroller(el));
    return scrollers.get(el);
  }

  function initScrollers() {
    $$('[data-scroller]').forEach(function (el) { safe('scroller', function () { getScroller(el); }); });
  }

  function createScroller(el) {
    var track = $('[data-scroller-track]', el);
    if (!track) return null;
    var prev = $('[data-scroller-prev]', el);
    var next = $('[data-scroller-next]', el);
    ensureLabel(prev, STRINGS.scrollerPrev);
    ensureLabel(next, STRINGS.scrollerNext);

    function measure() {
      var rtl = window.getComputedStyle(track).direction === 'rtl';
      var max = Math.max(0, track.scrollWidth - track.clientWidth);
      var type = rtl ? getRtlScrollType() : null;
      return { rtl: rtl, max: max, type: type, pos: normalizeScroll(track.scrollLeft, max, rtl, type) };
    }

    function scrollToPos(pos, smooth) {
      var m = measure();
      var left = denormalizeScroll(pos, m.max, m.rtl, m.type);
      var behavior = smooth && !reducedMotion.matches() ? 'smooth' : 'instant';
      if (typeof track.scrollTo === 'function') {
        try { track.scrollTo({ left: left, behavior: behavior }); return; } catch (_) { /* "instant" unknown */ }
      }
      track.scrollLeft = left;
    }

    function step(dir) {
      var m = measure();
      scrollToPos(m.pos + dir * Math.max(1, track.clientWidth * 0.85), true);
    }

    function update() {
      var m = measure();
      var overflow = m.max > EPS;
      if (prev) prev.hidden = !overflow;
      if (next) next.hidden = !overflow;
      if (!overflow) return;
      var atStart = m.pos <= EPS;
      var atEnd = m.pos >= m.max - EPS;
      // Do not strand keyboard focus on a button that is about to become disabled.
      var active = doc.activeElement;
      if (active === prev && atStart && next && !atEnd) focusEl(next, true);
      else if (active === next && atEnd && prev && !atStart) focusEl(prev, true);
      if (prev) prev.disabled = atStart;
      if (next) next.disabled = atEnd;
    }

    var queue = rafThrottle(update, 'scroller');
    track.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue, { passive: true });
    window.addEventListener('load', queue);
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(queue);
      ro.observe(track);
      Array.prototype.forEach.call(track.children, function (child) { ro.observe(child); });
    }
    if (prev) prev.addEventListener('click', function () { step(-1); });
    if (next) next.addEventListener('click', function () { step(1); });
    update();

    return {
      update: queue,
      reset: function () {
        scrollToPos(0, false);
        update();
        queue();
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Projects filter                                                     */
  /* ------------------------------------------------------------------ */

  function formatCount(count) {
    if (count === 1) return STRINGS.projectsOne;
    if (count === 0) return STRINGS.projectsNone;
    return STRINGS.projectsMany.replace('{n}', String(count));
  }

  function initProjects() {
    $$('[data-projects]').forEach(function (section) {
      safe('projects', function () { initProjectSection(section); });
    });
  }

  function initProjectSection(section) {
    var chips = $$('[data-filter]', section);
    var items = $$('[data-project]', section);
    var count = $('[data-filter-count]', section);
    var scrollerEl = $('[data-scroller]', section);
    var scroller = null;
    if (scrollerEl) safe('projects scroller', function () { scroller = getScroller(scrollerEl); });

    function apply(value) {
      chips.forEach(function (chip) {
        chip.setAttribute('aria-pressed', chip.getAttribute('data-filter') === value ? 'true' : 'false');
      });
      var visible = 0;
      items.forEach(function (item) {
        var types = (item.getAttribute('data-type') || '').split(/\s+/);
        var show = value === 'all' || types.indexOf(value) !== -1;
        item.hidden = !show;
        if (show) visible++;
      });
      if (count) {
        var text = formatCount(visible);
        if (count.textContent !== text) count.textContent = text;
      }
      if (scroller) scroller.reset();
    }

    var pressed = null;
    chips.forEach(function (chip) { if (!pressed && chip.getAttribute('aria-pressed') === 'true') pressed = chip; });
    apply(pressed ? pressed.getAttribute('data-filter') || 'all' : 'all');

    chips.forEach(function (chip) {
      chip.addEventListener('click', function () { apply(chip.getAttribute('data-filter') || 'all'); });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Team bio dialogs                                                    */
  /* ------------------------------------------------------------------ */

  var dialogOpeners = typeof WeakMap === 'function' ? new WeakMap() : null;
  var readyDialogs = typeof WeakSet === 'function' ? new WeakSet() : null;

  function syncDialogClass() {
    html.classList.toggle('dialog-open', !!doc.querySelector('dialog[open]'));
  }

  function closeDialog(dlg) {
    if (typeof dlg.close === 'function') {
      dlg.close();
    } else {
      dlg.removeAttribute('open');
      onDialogClosed(dlg);
    }
  }

  function onDialogClosed(dlg) {
    syncDialogClass();
    var opener = dialogOpeners ? dialogOpeners.get(dlg) : null;
    if (dialogOpeners) dialogOpeners.delete(dlg);
    if (skipFocusReturn && skipFocusReturn.has(dlg)) {
      skipFocusReturn.delete(dlg);
      return;
    }
    if (opener && doc.contains(opener)) focusEl(opener);
  }

  function isOutside(dlg, e) {
    var r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }

  function setupDialog(dlg) {
    if (readyDialogs) {
      if (readyDialogs.has(dlg)) return;
      readyDialogs.add(dlg);
    }
    $$('[data-dialog-close]', dlg).forEach(function (btn) {
      ensureLabel(btn, STRINGS.dialogClose);
      btn.addEventListener('click', function () { closeDialog(dlg); });
    });
    // Backdrop click: both press and release on the backdrop (a text selection
    // dragged out of the dialog must not close it).
    var downOnBackdrop = false;
    dlg.addEventListener(window.PointerEvent ? 'pointerdown' : 'mousedown', function (e) {
      downOnBackdrop = e.target === dlg && isOutside(dlg, e);
    });
    dlg.addEventListener('click', function (e) {
      var hit = downOnBackdrop && e.target === dlg && isOutside(dlg, e);
      downOnBackdrop = false;
      if (hit) closeDialog(dlg);
    });
    // Escape is handled natively by showModal() (cancel -> close). Fallback only:
    dlg.addEventListener('keydown', function (e) {
      if (typeof dlg.showModal !== 'function' && (e.key === 'Escape' || e.key === 'Esc') && dlg.hasAttribute('open')) {
        e.preventDefault();
        closeDialog(dlg);
      }
    });
    dlg.addEventListener('close', function () { onDialogClosed(dlg); });
  }

  function openDialog(dlg, opener) {
    setupDialog(dlg);
    if (dlg.open || dlg.hasAttribute('open')) return;
    if (dialogOpeners) dialogOpeners.set(dlg, opener || doc.activeElement);
    var modal = false;
    if (typeof dlg.showModal === 'function') {
      try { dlg.showModal(); modal = true; } catch (err) { report('dialog', err); }
    }
    if (!modal) {
      dlg.setAttribute('open', '');
      focusEl($('[data-dialog-close]', dlg) || dlg);
    }
    syncDialogClass();
  }

  function initDialogs() {
    $$('dialog[data-dialog]').forEach(function (dlg) { safe('dialog', function () { setupDialog(dlg); }); });
    doc.addEventListener('click', function (e) {
      var opener = closest(e.target, '[data-dialog-open]');
      if (!opener) return;
      var dlg = doc.getElementById(opener.getAttribute('data-dialog-open'));
      if (!dlg || dlg.tagName !== 'DIALOG') return;
      e.preventDefault();
      openDialog(dlg, opener);
    });
    syncDialogClass();
  }

  /* ------------------------------------------------------------------ */
  /* Contact form -> mailto:                                             */
  /* ------------------------------------------------------------------ */

  var BIDI_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
  var EMAIL_RE = /^[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]{2,}$/;
  var FIELD_NAMES = ['name', 'phone', 'email', 'message'];

  function clean(value) {
    return value == null ? '' : String(value).replace(BIDI_MARKS, '').replace(/\r\n?/g, '\n').trim();
  }

  function isEmail(v) { return EMAIL_RE.test(v); }

  function isPhone(v) {
    if (!/^\+?[\d\s\-().]+$/.test(v)) return false;
    var digits = v.replace(/\D/g, '').length;
    return digits >= 7 && digits <= 15;
  }

  /**
   * values: { name, phone, email, message }; a field that is absent from the form is null.
   * Returns { fieldName: errorCode } for invalid fields only.
   */
  function validateContact(values) {
    var errors = {};
    var name = clean(values.name);
    var phone = clean(values.phone);
    var email = clean(values.email);
    var message = clean(values.message);

    if (values.name != null && !name) errors.name = 'nameRequired';

    var hasPhone = values.phone != null;
    var hasEmail = values.email != null;
    if ((hasPhone || hasEmail) && !phone && !email) {
      if (hasPhone) errors.phone = 'contactRequired';
      if (hasEmail) errors.email = 'contactRequired';
    } else {
      if (phone && !isPhone(phone)) errors.phone = 'phoneInvalid';
      if (email && !isEmail(email)) errors.email = 'emailInvalid';
    }

    if (values.message != null) {
      if (!message) errors.message = 'messageRequired';
      else if (Array.from(message).length < 5) errors.message = 'messageShort';
    }
    return errors;
  }

  /**
   * Builds the mailto: URL. Returns null when the address is unusable.
   * If the URL would exceed maxLength, the message is shortened (on a code-point
   * boundary) and marked; { truncated: true } is reported.
   */
  function buildMailto(address, data, maxLength) {
    address = clean(address);
    if (!isEmail(address) || /[?&#]/.test(address)) return null;
    var L = STRINGS.mailLabels;
    var topic = clean(data.topic);
    var subject = STRINGS.mailSubject.replace('{topic}', topic || STRINGS.mailTopicFallback);
    var head = [];
    if (clean(data.name)) head.push(L.name + ': ' + clean(data.name));
    if (clean(data.phone)) head.push(L.phone + ': ' + clean(data.phone));
    if (clean(data.email)) head.push(L.email + ': ' + clean(data.email));
    if (topic) head.push(L.topic + ': ' + topic);
    head.push('', L.message + ':');

    var enc = function (str) { return encodeURIComponent(str.replace(/\r\n?|\n/g, '\r\n')); };
    var build = function (msg) {
      return 'mailto:' + address + '?subject=' + enc(subject) + '&body=' + enc(head.concat(msg).join('\n'));
    };

    var message = clean(data.message);
    var url = build(message);
    var limit = maxLength || Infinity;
    // The whole enquiry as plain text, never shortened: used by the "copy" fallback.
    var text = subject + '\n\n' + head.concat(message).join('\n');
    if (url.length <= limit) return { url: url, truncated: false, text: text };

    var chars = Array.from(message);
    var lo = 0;
    var hi = chars.length;
    var shortened = function (k) { return chars.slice(0, k).join('').trim() + '…\n\n' + STRINGS.mailTruncatedMark; };
    while (lo < hi) { // largest k whose URL fits
      var mid = Math.ceil((lo + hi) / 2);
      if (build(shortened(mid)).length <= limit) lo = mid; else hi = mid - 1;
    }
    return { url: build(shortened(lo)), truncated: true, text: text };
  }

  function openUrl(url) {
    if (TEST && typeof TEST.openUrl === 'function') TEST.openUrl(url);
    else window.location.href = url;
  }

  function initContactForms() {
    $$('form[data-contact-form]').forEach(function (form) {
      safe('contact form', function () { initContactForm(form); });
    });
  }

  function initContactForm(form) {
    form.noValidate = true;
    var status = $('[data-form-status]', form);
    var statusTimer = null;
    var fields = {};
    var errorEls = {};
    var codes = {};

    function field(name) {
      var el = form.elements.namedItem(name);
      return el && el.nodeType === 1 ? el : null;
    }

    FIELD_NAMES.forEach(function (name) {
      var el = field(name);
      var err = form.querySelector('[data-error-for="' + name + '"]');
      fields[name] = el;
      errorEls[name] = err;
      // Associate the message with its field so it is read when the field is focused.
      if (el && err) {
        if (!err.id) {
          var id = 'error-' + name;
          var i = 2;
          while (doc.getElementById(id)) id = 'error-' + name + '-' + i++;
          err.id = id;
        }
        var ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
        if (ids.indexOf(err.id) === -1) el.setAttribute('aria-describedby', ids.concat(err.id).join(' '));
      }
    });

    function setError(name, code) {
      var el = fields[name];
      if (!el) return;
      codes[name] = code || null;
      if (code) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
      if (errorEls[name]) errorEls[name].textContent = code ? STRINGS.errors[code] : '';
    }

    function setStatus(text) {
      if (!status) return;
      if (statusTimer !== null) window.clearTimeout(statusTimer);
      status.textContent = '';
      statusTimer = null;
      // Re-set after a beat so a repeated identical message is announced again.
      if (text) statusTimer = window.setTimeout(function () { statusTimer = null; status.textContent = text; }, 60);
    }

    FIELD_NAMES.forEach(function (name) {
      var el = fields[name];
      if (!el) return;
      var partner = name === 'phone' ? 'email' : name === 'email' ? 'phone' : null;
      var clear = function () {
        if (codes[name]) setError(name, null);
        if (partner && codes[partner] === 'contactRequired') setError(partner, null);
      };
      el.addEventListener('input', clear);
      el.addEventListener('change', clear);
    });

    function topicLabel() {
      var el = field('topic');
      if (!el) return '';
      if (el.tagName === 'SELECT') {
        var opt = el.options[el.selectedIndex];
        return opt && opt.value ? clean(opt.text) : '';
      }
      return clean(el.value);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var values = {};
      FIELD_NAMES.forEach(function (name) { values[name] = fields[name] ? fields[name].value : null; });
      var errors = validateContact(values);
      FIELD_NAMES.forEach(function (name) { setError(name, errors[name] || null); });

      var firstInvalid = null;
      Array.prototype.some.call(form.elements, function (el) {
        if (el.name && errors[el.name] && fields[el.name] === el) { firstInvalid = el; return true; }
        return false;
      });
      if (firstInvalid) {
        setStatus('');
        focusEl(firstInvalid);
        return;
      }

      var result = buildMailto(form.getAttribute('data-mailto'), {
        name: values.name,
        phone: values.phone,
        email: values.email,
        topic: topicLabel(),
        message: values.message
      }, MAILTO_MAX);

      if (!result) {
        report('contact form', new Error('missing or invalid data-mailto'));
        setStatus(STRINGS.formNoAddress);
        return;
      }
      var ok = withEmail(STRINGS.formSuccess);
      setStatus(result.truncated ? ok + ' ' + STRINGS.formTruncated : ok);
      lastText = result.text;
      if (copyBtn) copyBtn.hidden = false;
      openUrl(result.url);
    });

    /* Fallback for visitors with no mail program: copy the composed enquiry. */
    var copyBtn = $('[data-form-copy]', form);
    var lastText = '';

    function withEmail(str) {
      return str.replace('{email}', clean(form.getAttribute('data-mailto')));
    }

    function copyText(text, done) {
      var legacy = function () {
        var ok = false;
        var area = doc.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.cssText = 'position:fixed;inset-block-start:0;inset-inline-start:0;opacity:0';
        doc.body.appendChild(area);
        try { area.select(); ok = doc.execCommand('copy'); } catch (_) { ok = false; }
        doc.body.removeChild(area);
        done(ok);
      };
      if (TEST && typeof TEST.copyText === 'function') { done(!!TEST.copyText(text)); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, legacy);
      } else legacy();
    }

    if (copyBtn) {
      copyBtn.hidden = true;
      copyBtn.addEventListener('click', function () {
        if (!lastText) return;
        copyText(lastText, function (ok) {
          setStatus(withEmail(ok ? STRINGS.formCopied : STRINGS.formCopyFailed));
          if (!ok) focusEl(copyBtn);
        });
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Click-to-load map                                                   */
  /* ------------------------------------------------------------------ */

  function initMaps() {
    doc.addEventListener('click', function (e) {
      var btn = closest(e.target, '[data-map-load]');
      if (!btn) return;
      var box = closest(btn, '[data-map]');
      if (!box) return;
      safe('map', function () { loadMap(box, btn); });
    });
  }

  function loadMap(box, btn) {
    var src = (box.getAttribute('data-map-src') || '').trim();
    if (!/^https:\/\//i.test(src)) { report('map', new Error('data-map-src must be an https URL')); return; }
    var frame = doc.createElement('iframe');
    frame.setAttribute('src', src);
    frame.setAttribute('title', box.getAttribute('data-map-title') || STRINGS.mapTitle);
    frame.setAttribute('loading', 'lazy');
    frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    frame.setAttribute('allowfullscreen', '');
    btn.parentNode.replaceChild(frame, btn);
    box.classList.add('is-loaded');
    // An iframe is focusable and stays in the tab order; only add tabindex if some
    // engine reports otherwise.
    if (frame.tabIndex < 0) frame.setAttribute('tabindex', '-1');
    focusEl(frame, true);
  }

  /* ------------------------------------------------------------------ */
  /* Footer year                                                         */
  /* ------------------------------------------------------------------ */

  function initYear() {
    var year = String(new Date().getFullYear());
    $$('[data-year]').forEach(function (el) { el.textContent = year; });
  }

  /* ------------------------------------------------------------------ */
  /* Topic links: <a href="#contact" data-topic="..."> preselects the     */
  /* matching option of select[name=topic] in the contact form.          */
  /* ------------------------------------------------------------------ */

  function initTopicLinks() {
    doc.addEventListener('click', function (e) {
      safe('topic link', function () {
        var link = closest(e.target, '[data-topic]');
        if (!link) return;
        var topic = link.getAttribute('data-topic');
        $$('[data-contact-form] select[name="topic"]').forEach(function (select) {
          Array.prototype.forEach.call(select.options, function (option) {
            if (option.value === topic || option.text === topic) select.value = option.value;
          });
        });
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */

  function boot() {
    safe('year', initYear);
    safe('header', initHeader);
    safe('nav', initNav);
    safe('scroll spy', initScrollSpy);
    safe('in-page links', initInPageLinks);
    safe('reel', initReels);
    safe('scrollers', initScrollers);
    safe('projects', initProjects);
    safe('dialogs', initDialogs);
    safe('contact form', initContactForms);
    safe('map', initMaps);
    safe('topic links', initTopicLinks);
  }

  if (TEST) {
    TEST.internals = {
      STRINGS: STRINGS,
      validateContact: validateContact,
      buildMailto: buildMailto,
      normalizeScroll: normalizeScroll,
      denormalizeScroll: denormalizeScroll,
      formatCount: formatCount
    };
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
