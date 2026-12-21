/* פולטין-גרונברג · shared site script (all pages). No dependencies. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function reduced() { return !!mqReduce.matches; }
  var hasIO = 'IntersectionObserver' in window;
  var PG = window.PG = window.PG || {};
  PG.reduced = reduced;
  PG.$ = $; PG.$$ = $$;

  /* ---------- theme (day / night) ---------- */
  var themeBtns = $$('[data-theme-toggle]');
  var metaTheme = $('meta[name="theme-color"]');
  function setTheme(t, save) {
    root.setAttribute('data-theme', t);
    themeBtns.forEach(function (b) { b.setAttribute('aria-checked', t === 'night' ? 'true' : 'false'); });
    if (metaTheme) metaTheme.setAttribute('content', t === 'night' ? '#11163A' : '#EEF6F1');
    if (save) { try { localStorage.setItem('pg-theme', t); } catch (e) {} }
  }
  setTheme(root.getAttribute('data-theme') === 'night' ? 'night' : 'day', false);
  themeBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'night' ? 'day' : 'night';
      if (document.startViewTransition && !reduced()) document.startViewTransition(function () { setTheme(next, true); });
      else setTheme(next, true);
    });
  });

  /* ---------- header: mobile menu ---------- */
  var menuBtn = $('.menu-btn'), nav = $('#nav');
  function setMenu(open, focusBtn) {
    if (!menuBtn || !nav) return;
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    nav.classList.toggle('open', open);
    var sr = $('.sr-only', menuBtn); if (sr) sr.textContent = open ? 'סגירת התפריט' : 'פתיחת התפריט';
    if (open) { var first = $('a', nav); if (first) first.focus(); }
    else if (focusBtn) menuBtn.focus();
  }
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', function () { setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'); });
    $$('a', nav).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) setMenu(false, true);
    });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('open') && !nav.contains(e.target) && !menuBtn.contains(e.target)) setMenu(false);
    });
    var mqDesk = window.matchMedia('(min-width: 1100px)');
    var onDesk = function () { if (mqDesk.matches) setMenu(false); };
    if (mqDesk.addEventListener) mqDesk.addEventListener('change', onDesk);
  }

  /* ---------- header: practice-areas dropdown (click / tap / keyboard) ---------- */
  $$('.sub-btn').forEach(function (btn) {
    var li = btn.closest('li'), sub = document.getElementById(btn.getAttribute('aria-controls'));
    if (!sub) return;
    function set(open, focusBtn) {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      sub.classList.toggle('open', open);
      if (!open && focusBtn) btn.focus();
    }
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') !== 'true';
      set(open);
      if (open) { var a = $('a', sub); if (a) a.focus(); }
    });
    li.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && sub.classList.contains('open')) { e.stopPropagation(); set(false, true); }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && sub.classList.contains('open')) {
        var links = $$('a', sub), i = links.indexOf(document.activeElement);
        if (i < 0 && e.key === 'ArrowUp') i = 0;
        e.preventDefault();
        links[(i + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length].focus();
      }
    });
    li.addEventListener('focusout', function (e) { if (e.relatedTarget && !li.contains(e.relatedTarget)) set(false); });
    document.addEventListener('click', function (e) { if (!li.contains(e.target)) set(false); });
  });

  /* ---------- scroll progress cue ---------- */
  var bar = $('.progress');
  if (bar) {
    var ticking = false;
    var upd = function () {
      ticking = false;
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var p = h > 40 ? Math.min(1, Math.max(0, window.scrollY / h)) : 0;
      bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    };
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    window.addEventListener('resize', upd);
    upd();
  }

  /* ---------- reveal on scroll (sparingly used) ---------- */
  var rv = $$('.rv, .rv-stagger');
  if (rv.length) {
    if (!hasIO || reduced()) rv.forEach(function (el) { el.classList.add('is-in'); });
    else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
      rv.forEach(function (el) { io.observe(el); });
    }
  }

  /* ---------- videos: poster first, src on first play, one at a time, paused off-screen ---------- */
  var vidIO = hasIO ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (!en.isIntersecting && !en.target.paused) en.target.pause(); });
  }, { threshold: 0.15 }) : null;
  var watched = [];
  function watch(v) { if (vidIO && watched.indexOf(v) < 0) { watched.push(v); vidIO.observe(v); } }
  document.addEventListener('play', function (e) {
    var v = e.target;
    if (!v || v.tagName !== 'VIDEO') return;
    $$('video').forEach(function (o) { if (o !== v && !o.paused) o.pause(); });
    watch(v);
  }, true);
  document.addEventListener('visibilitychange', function () {
    root.classList.toggle('page-hidden', document.hidden);
    if (document.hidden) $$('video').forEach(function (v) { if (!v.paused) v.pause(); });
  });
  PG.ensureSrc = function (v) {
    var src = v.getAttribute('data-src');
    if (src && v.getAttribute('src') !== src) { v.setAttribute('src', src); }
  };
  PG.playVideo = function (v) {
    PG.ensureSrc(v);
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
    return p;
  };
  PG.setVidBtn = function (btn, playing) {
    if (!btn) return;
    var t = $('.vb-t', btn); if (t) t.textContent = playing ? 'השהיית הווידאו' : 'הפעלת הווידאו';
    var ip = $('.i-pause', btn), il = $('.i-play', btn);
    if (ip) ip.style.display = playing ? '' : 'none';
    if (il) il.style.display = playing ? 'none' : '';
  };
  $$('[data-video]').forEach(function (box) {
    var v = $('video', box), btn = $('.vid-btn', box), cover = $('.vid-cover', box);
    if (!v) return;
    function toggle() { if (v.paused) PG.playVideo(v); else v.pause(); }
    if (btn) btn.addEventListener('click', toggle);
    if (cover) cover.addEventListener('click', toggle);
    v.addEventListener('play', function () { box.classList.add('is-playing'); PG.setVidBtn(btn, true); });
    v.addEventListener('pause', function () { box.classList.remove('is-playing'); PG.setVidBtn(btn, false); });
    PG.setVidBtn(btn, false);
  });

  /* ---------- project atlas: filters with FLIP glide, cards open in place ---------- */
  $$('[data-atlas]').forEach(function (atlas) {
    var cards = $$('.pcard', atlas);
    var groups = $$('.city-group', atlas);
    var statusEl = $('.atlas-status', atlas), moreBox = $('.atlas-more', atlas), emptyEl = $('.atlas-empty', atlas);
    var moreBtn = $('[data-atlas-more]', atlas);
    var LIMIT = parseInt(atlas.getAttribute('data-limit') || '0', 10);
    var state = { city: 'all', type: 'all', all: !LIMIT };
    function flip(mutate) {
      var canAnim = !reduced() && typeof Element.prototype.animate === 'function';
      var first = new Map();
      if (canAnim) cards.forEach(function (c) { first.set(c, c.offsetParent ? c.getBoundingClientRect() : null); });
      mutate();
      if (!canAnim) return;
      cards.forEach(function (c) {
        if (!c.offsetParent) return;
        var f = first.get(c), l = c.getBoundingClientRect();
        if (!f) {
          c.animate([{ opacity: 0, transform: 'translateY(16px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
          return;
        }
        var dx = f.left - l.left, dy = f.top - l.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          c.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' });
        }
      });
    }
    function closeCard(c, focusBtn) {
      c.classList.remove('is-open');
      var b = $('.pc-btn', c); if (!b) return;
      b.setAttribute('aria-expanded', 'false');
      var t = $('.pc-btn-t', b); if (t) t.textContent = 'פרטי הפרויקט';
      if (focusBtn) b.focus({ preventScroll: true });
    }
    function apply(animate) {
      var run = function () {
        var limited = !state.all && state.city === 'all' && state.type === 'all';
        var matches = 0, shown = 0;
        cards.forEach(function (c) {
          var ok = (state.city === 'all' || c.getAttribute('data-city') === state.city) && (state.type === 'all' || c.getAttribute('data-type') === state.type);
          if (ok) matches++;
          var vis = ok && (!limited || shown < LIMIT);
          if (vis) shown++;
          if (!vis && c.classList.contains('is-open')) closeCard(c, false);
          c.hidden = !vis;
        });
        groups.forEach(function (g) { g.hidden = !$$('.pcard', g).some(function (c) { return !c.hidden; }); });
        if (statusEl) statusEl.textContent = shown === matches ? (matches === 1 ? 'מוצג פרויקט אחד' : 'מוצגים ' + matches + ' פרויקטים') : 'מוצגים ' + shown + ' מתוך ' + matches + ' פרויקטים';
        if (moreBox && moreBtn) moreBox.hidden = !(limited && matches > LIMIT);
        if (emptyEl) emptyEl.hidden = matches !== 0;
      };
      if (animate === false) run(); else flip(run);
    }
    function setFilter(group, value, run) {
      state[group] = value;
      $$('.chip[data-group="' + group + '"]', atlas).forEach(function (ch) { ch.setAttribute('aria-pressed', ch.getAttribute('data-value') === value ? 'true' : 'false'); });
      if (run !== false) apply();
    }
    atlas.PGfilter = setFilter;
    $$('.chip', atlas).forEach(function (ch) {
      ch.addEventListener('click', function () { setFilter(ch.getAttribute('data-group'), ch.getAttribute('data-value')); });
    });
    if (moreBtn) moreBtn.addEventListener('click', function () {
      state.all = true; apply();
      var firstNew = cards[LIMIT]; if (firstNew) { var b = $('.pc-btn', firstNew); if (b) b.focus({ preventScroll: true }); }
    });
    var reset = $('[data-atlas-reset]', atlas);
    if (reset) reset.addEventListener('click', function () { setFilter('city', 'all', false); setFilter('type', 'all'); });
    cards.forEach(function (c) {
      var b = $('.pc-btn', c);
      if (!b) return;
      b.addEventListener('click', function () {
        var open = !c.classList.contains('is-open');
        flip(function () {
          cards.forEach(function (o) { if (o !== c && o.classList.contains('is-open')) closeCard(o, false); });
          if (open) {
            c.classList.add('is-open'); b.setAttribute('aria-expanded', 'true');
            var t = $('.pc-btn-t', b); if (t) t.textContent = 'סגירת הפרטים';
          } else closeCard(c, false);
        });
        if (open) {
          var r = c.getBoundingClientRect();
          if (r.top < 80 || r.bottom > window.innerHeight) c.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'nearest' });
        }
      });
      var cl = $('.pc-close', c);
      if (cl) cl.addEventListener('click', function () { flip(function () { closeCard(c, true); }); });
    });
    // URL preset: projects/?city=raanana&type=tama-38-1
    try {
      var q = new URLSearchParams(location.search);
      if (q.get('city') && $('.chip[data-group="city"][data-value="' + q.get('city') + '"]', atlas)) setFilter('city', q.get('city'), false);
      if (q.get('type') && $('.chip[data-group="type"][data-value="' + q.get('type') + '"]', atlas)) setFilter('type', q.get('type'), false);
    } catch (e) {}
    apply(false);
  });
  // in-page links that filter an atlas on the same page (home)
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[data-filter-type]') : null;
    if (!a) return;
    var hash = (a.getAttribute('href') || '').split('#')[1];
    var target = hash ? document.getElementById(hash) : null;
    var atlas = target ? (target.matches('[data-atlas]') ? target : $('[data-atlas]', target)) : null;
    if (!atlas || !atlas.PGfilter) return;
    e.preventDefault();
    atlas.PGfilter('city', 'all', false); atlas.PGfilter('type', a.getAttribute('data-filter-type'));
    target.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    var h = $('h2', target); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  });

  /* ---------- contact form: mailto, never claims the message was sent ---------- */
  $$('form[data-mailto]').forEach(function (form) {
    var to = form.getAttribute('data-mailto');
    var phone = form.getAttribute('data-phone') || '';
    var subjPrefix = form.getAttribute('data-subject') || 'פנייה מהאתר';
    var invalidMsg = form.getAttribute('data-invalid') || 'כדי שנוכל לחזור אליכם, מלאו שם וגם טלפון או דוא״ל.';
    var statusEl = $('.form-status', form);
    var sel = $('select[name="topic"]', form);
    try {
      var topic = new URLSearchParams(location.search).get('topic');
      if (topic && sel && $('option[value="' + topic + '"]', sel)) sel.value = topic;
    } catch (e) {}
    function field(n) { var f = form.elements[n]; return f ? String(f.value || '').trim() : ''; }
    function compose() {
      var topicTxt = sel && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].text : '';
      var lines = ['שם: ' + field('name')];
      if (field('phone')) lines.push('טלפון: ' + field('phone'));
      if (field('email')) lines.push('דוא״ל: ' + field('email'));
      if (topicTxt) lines.push('נושא: ' + topicTxt);
      lines.push('', field('message') || '(לא נכתב פירוט)');
      return { subject: subjPrefix + ': ' + (topicTxt || 'כללי') + ' · ' + field('name'), body: lines.join('\n') };
    }
    function copyText(txt, box, btn) {
      var done = function () { btn.textContent = 'ההודעה הועתקה'; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done, function () { box.select(); try { document.execCommand('copy'); done(); } catch (e) {} });
      } else { box.select(); try { document.execCommand('copy'); done(); } catch (e) {} }
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      $$('[aria-invalid]', form).forEach(function (f) { f.removeAttribute('aria-invalid'); });
      var name = field('name'), ph = field('phone'), em = field('email');
      statusEl.hidden = false;
      statusEl.textContent = '';
      if (!name || (!ph && !em)) {
        var bad = !name ? form.elements.name : form.elements.phone;
        bad.setAttribute('aria-invalid', 'true');
        statusEl.textContent = invalidMsg;
        bad.focus();
        return;
      }
      var m = compose();
      var href = 'mailto:' + to + '?subject=' + encodeURIComponent(m.subject) + '&body=' + encodeURIComponent(m.body);
      var p1 = document.createElement('p');
      p1.style.margin = '0';
      p1.textContent = 'פתחנו הודעת דוא״ל מוכנה אל ' + to + '. ההודעה עדיין לא נשלחה: כדי לשלוח אותה לחצו "שליחה" בתוכנת הדוא״ל שלכם.';
      var p2 = document.createElement('p');
      p2.style.margin = '.6em 0 0';
      p2.textContent = 'לא נפתחה תוכנת דוא״ל? העתיקו את ההודעה ושלחו אותה אל ' + to + (phone ? ', או התקשרו ' + phone + '.' : '.');
      var box = document.createElement('textarea');
      box.className = 'copy-box'; box.readOnly = true; box.value = m.body;
      box.setAttribute('aria-label', 'נוסח ההודעה להעתקה');
      var row = document.createElement('div'); row.className = 'row';
      var cbtn = document.createElement('button'); cbtn.type = 'button'; cbtn.className = 'btn btn-ghost btn-small'; cbtn.textContent = 'העתקת ההודעה';
      cbtn.addEventListener('click', function () { copyText(m.subject + '\n\n' + m.body, box, cbtn); });
      var again = document.createElement('a'); again.className = 'btn btn-ghost btn-small'; again.href = href; again.textContent = 'פתיחת הדוא״ל שוב';
      row.appendChild(cbtn); row.appendChild(again);
      statusEl.appendChild(p1); statusEl.appendChild(p2); statusEl.appendChild(box); statusEl.appendChild(row);
      window.location.href = href;
    });
  });

  /* ---------- map: the Google embed loads only after a click ---------- */
  $$('[data-map-load]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var box = document.getElementById(btn.getAttribute('aria-controls'));
      if (!box) return;
      if (!box.firstChild) {
        var f = document.createElement('iframe');
        f.src = btn.getAttribute('data-map-load');
        f.title = btn.getAttribute('data-map-title') || 'מפה';
        f.loading = 'lazy';
        f.referrerPolicy = 'no-referrer-when-downgrade';
        f.width = '600'; f.height = '360';
        box.appendChild(f);
      }
      box.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      btn.hidden = true;
      var h = box.querySelector('iframe'); if (h) h.focus();
    });
  });
})();
