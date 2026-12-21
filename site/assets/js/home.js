/* פולטין-גרונברג · home page: the interactive city (concept F). Loaded after site.js. */
(function () {
  'use strict';
  var PG = window.PG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var citySvg = $('#city-svg');
  var hero = $('#city');
  if (!citySvg || !hero) return;
  var reduced = PG.reduced || function () { return false; };
  var mqWide = window.matchMedia('(min-width: 1024px)');
  var dataEl = $('#city-data');
  var CFG = {};
  try { CFG = JSON.parse(dataEl ? dataEl.textContent : '{}'); } catch (e) { CFG = {}; }
  var DATA = CFG.buildings || {};
  var BOXES = CFG.boxes || {};
  var ORDER = (CFG.order || ['renewal', 'realestate', 'commercial', 'retail', 'office']).filter(function (k) { return DATA[k]; });
  var cityBox = $('#city-box');

  /* ---------- entrance: .is-in when the city first becomes visible ---------- */
  function cityIn() {
    citySvg.classList.add('is-in');
    if (cityBox) cityBox.classList.add('is-ready');
    setTimeout(function () { citySvg.classList.add('is-settled'); }, 1600);
  }
  if ('IntersectionObserver' in window) {
    var once = new IntersectionObserver(function (en) {
      if (en.some(function (x) { return x.isIntersecting; })) { cityIn(); once.disconnect(); }
    }, { threshold: 0.12 });
    once.observe(citySvg);
  } else cityIn();

  /* ---------- ambient motion: pause button, off-screen, hidden tab ---------- */
  var motionBtn = $('#motion-btn');
  function setStill(still) {
    root.classList.toggle('is-still', still);
    if (!motionBtn) return;
    $('.mb-t', motionBtn).textContent = still ? 'הפעלת תנועה' : 'עצירת תנועה';
    motionBtn.setAttribute('aria-pressed', still ? 'true' : 'false');
    $('.i-pause', motionBtn).style.display = still ? 'none' : '';
    $('.i-play', motionBtn).style.display = still ? '' : 'none';
  }
  function syncReduce() { if (motionBtn) motionBtn.hidden = reduced(); }
  syncReduce();
  var mqR = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (mqR.addEventListener) mqR.addEventListener('change', syncReduce);
  if (motionBtn) motionBtn.addEventListener('click', function () { setStill(!root.classList.contains('is-still')); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      var vis = entries[0].isIntersecting;
      hero.classList.toggle('is-off', !vis);
    }, { threshold: 0.01 }).observe(hero);
  }

  /* ---------- buildings and the panel ---------- */
  var panel = $('#city-panel'), panelTitle = $('#panel-title');
  var video = $('#panel-video'), pimg = $('#panel-img'), vidBtn = $('#vid-btn'), note = $('#media-note'), media = $('#panel-media');
  var hint = $('#city-hint');
  var current = null, lastTrigger = null;
  var blds = {};
  $$('.bld', citySvg).forEach(function (g) { blds[g.getAttribute('data-id')] = g; });

  function setVidBtn(playing) { if (PG.setVidBtn) PG.setVidBtn(vidBtn, playing); if (media) media.classList.toggle('is-playing', playing); }
  function pauseVideo() { if (video && !video.paused) video.pause(); setVidBtn(false); }
  function playVideo() { if (!video) return; if (PG.playVideo) PG.playVideo(video); else video.play(); }
  if (video) {
    vidBtn.addEventListener('click', function () { if (video.paused) playVideo(); else pauseVideo(); });
    video.addEventListener('pause', function () { setVidBtn(false); });
    video.addEventListener('play', function () { setVidBtn(true); });
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { if (!en[0].isIntersecting) pauseVideo(); }, { threshold: 0.01 }).observe(hero);
  }

  function linkAction(a, cfg) {
    if (!a) return;
    if (!cfg) { a.hidden = true; return; }
    a.hidden = false;
    a.textContent = cfg.label;
    a.setAttribute('href', cfg.href);
  }
  function fillPanel(id) {
    var d = DATA[id];
    panel.setAttribute('data-id', id);
    $('#panel-kicker').textContent = d.kicker || '';
    panelTitle.textContent = d.title;
    $('#panel-text').textContent = d.text || '';
    var ul = $('#panel-list'); ul.textContent = '';
    (d.list || []).forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
    ul.hidden = !(d.list && d.list.length);
    linkAction($('#panel-cta1'), d.cta1); linkAction($('#panel-cta2'), d.cta2);
    var icon = $('#panel-icon');
    if (BOXES[id]) icon.setAttribute('viewBox', BOXES[id]);
    $('use', icon).setAttribute('href', '#art-' + id);
    pauseVideo();
    if (d.video) {
      pimg.hidden = true; video.hidden = false; vidBtn.hidden = false;
      note.textContent = 'צילום אילוסטרציה';
      video.setAttribute('poster', d.poster || '');
      video.setAttribute('data-src', d.video);
      if (!reduced()) playVideo(); else setVidBtn(false);
    } else {
      video.removeAttribute('src'); video.removeAttribute('data-src'); try { video.load(); } catch (e) {}
      video.hidden = true; vidBtn.hidden = true;
      if (d.img) { pimg.hidden = false; pimg.src = d.img; pimg.alt = d.imgAlt || ''; if (d.imgW) { pimg.width = d.imgW; pimg.height = d.imgH; } }
      note.textContent = d.imgNote || '';
      note.hidden = !d.imgNote;
    }
    if (d.video) note.hidden = false;
  }
  function rove(id, focus) {
    ORDER.forEach(function (k) { if (blds[k]) blds[k].setAttribute('tabindex', k === id ? '0' : '-1'); });
    if (focus && blds[id]) blds[id].focus();
  }
  function select(id, opts) {
    opts = opts || {};
    if (!DATA[id]) return;
    var was = current;
    current = id;
    lastTrigger = opts.trigger || lastTrigger;
    citySvg.classList.add('has-sel'); if (cityBox) cityBox.classList.add('has-sel');
    Object.keys(blds).forEach(function (k) {
      blds[k].classList.toggle('is-sel', k === id);
      blds[k].setAttribute('aria-expanded', k === id ? 'true' : 'false');
    });
    $$('.pin').forEach(function (p) { p.classList.toggle('is-sel', p.getAttribute('data-id') === id); });
    $$('.bl-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-id') === id ? 'true' : 'false'); });
    fillPanel(id);
    rove(id, false);
    hero.classList.add('is-open');
    panel.hidden = false;
    if (was !== id) { panel.classList.remove('is-in'); void panel.offsetWidth; panel.classList.add('is-in'); }
    if (hint) hint.classList.add('is-done');
    if (opts.keyboard) panelTitle.focus({ preventScroll: true });
    if (opts.scroll === 'stage') {
      $('#stage').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    } else if (opts.scroll !== false) {
      var r = panel.getBoundingClientRect();
      var needs = mqWide.matches ? (r.top < 70 || r.top > window.innerHeight * 0.6) : (r.top > window.innerHeight * 0.55 || r.top < 70);
      if (needs) setTimeout(function () { panel.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); }, reduced() ? 0 : 280);
    }
  }
  function closePanel() {
    current = null;
    citySvg.classList.remove('has-sel'); if (cityBox) cityBox.classList.remove('has-sel');
    Object.keys(blds).forEach(function (k) { blds[k].classList.remove('is-sel'); blds[k].setAttribute('aria-expanded', 'false'); });
    $$('.pin').forEach(function (p) { p.classList.remove('is-sel'); });
    $$('.bl-btn').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    pauseVideo();
    panel.hidden = true;
    hero.classList.remove('is-open');
    if (lastTrigger && document.contains(lastTrigger)) {
      try { lastTrigger.focus({ preventScroll: true }); } catch (e) { lastTrigger.focus(); }
    }
  }
  function toggle(id, opts) { if (current === id) closePanel(); else select(id, opts); }
  rove(ORDER[0], false);
  Object.keys(blds).forEach(function (k) {
    var g = blds[k];
    g.addEventListener('click', function () { rove(k, false); toggle(k, { trigger: g }); });
    g.addEventListener('keydown', function (e) {
      var i = ORDER.indexOf(k), n = null;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); toggle(k, { trigger: g, keyboard: true }); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') n = ORDER[(i + 1) % ORDER.length];
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') n = ORDER[(i - 1 + ORDER.length) % ORDER.length];
      else if (e.key === 'Home') n = ORDER[0];
      else if (e.key === 'End') n = ORDER[ORDER.length - 1];
      if (n) { e.preventDefault(); rove(n, true); }
    });
  });
  $$('.pin').forEach(function (p) {
    p.addEventListener('click', function () { var id = p.getAttribute('data-id'); toggle(id, { trigger: blds[id] }); });
  });
  $$('.bl-btn').forEach(function (b) {
    b.addEventListener('click', function (e) { toggle(b.getAttribute('data-id'), { trigger: b, keyboard: e.detail === 0 }); });
  });
  $('#panel-close').addEventListener('click', closePanel);
  $$('.panel-nav button').forEach(function (b) {
    b.addEventListener('click', function (e) {
      var i = ORDER.indexOf(current);
      var step = parseInt(b.getAttribute('data-step'), 10);
      var next = ORDER[(i + step + ORDER.length) % ORDER.length];
      select(next, { keyboard: e.detail === 0, scroll: false });
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && current && hero.contains(document.activeElement)) closePanel();
  });
  $$('[data-open]').forEach(function (b) {
    b.addEventListener('click', function () { var id = b.getAttribute('data-open'); select(id, { trigger: b, scroll: 'stage' }); });
  });
})();
