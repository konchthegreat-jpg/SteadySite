/* STEADY shared behaviour: error trap, mobile menu, scroll reveals,
   boot loader, image lightbox. Loaded first on every page. */
(function () {
  'use strict';

  /* error trap: never let a failure die silently */
  var trap = document.getElementById('errTrap');
  window.addEventListener('error', function (e) {
    if (!trap) return;
    trap.style.display = 'block';
    trap.textContent = 'Script error: ' + (e.message || 'unknown') + (e.lineno ? ' (line ' + e.lineno + ')' : '');
  });

  /* mobile menu */
  var toggle = document.querySelector('.nav-toggle');
  var menu = document.getElementById('mobileMenu');
  function setMenu(open) {
    document.body.classList.toggle('menu-open', open);
    if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (toggle && menu) {
    toggle.addEventListener('click', function () { setMenu(!document.body.classList.contains('menu-open')); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && document.body.classList.contains('menu-open')) { setMenu(false); toggle.focus(); }
    });
    window.addEventListener('resize', function () { if (window.innerWidth > 1080) setMenu(false); });
  }

  /* motion design: word-level text reveal.
     Each word fades up from blurred to sharp with a small rise, ~0.05s stagger,
     fast-then-slow easing, no bounces or scale pops. Plain-text elements only. */
  function initWords() {
    var els = document.querySelectorAll('.reveal-words');
    els.forEach(function (el) {
      if (el.querySelector('*')) return; /* keep markup intact: block reveal only */
      var deep = el.classList.contains('display') || el.tagName === 'H1';
      var step = deep ? 0.06 : 0.045;
      var words = el.textContent.trim().split(/\s+/);
      el.textContent = '';
      words.forEach(function (w, i) {
        var s = document.createElement('span');
        s.className = 'w';
        s.textContent = w;
        s.style.setProperty('--wd', (i * step).toFixed(3) + 's');
        el.appendChild(s);
        el.appendChild(document.createTextNode(' '));
      });
    });
  }

  /* staggered groups: children arrive one after another, one shared speed,
     evenly spaced. .rv-fade is the opacity-only variant for draggable panels. */
  function initStagger() {
    document.querySelectorAll('.reveal-stagger, .rv-fade').forEach(function (el) {
      el.classList.add('rv-ready');
      Array.prototype.forEach.call(el.children, function (child, i) {
        child.style.setProperty('--rd', (Math.min(i, 8) * 0.07).toFixed(2) + 's');
      });
    });
  }

  /* scroll reveals */
  function initReveal() {
    var els = document.querySelectorAll('.reveal, .reveal-words, .reveal-stagger, .rv-fade');
    if (!('IntersectionObserver' in window)) { els.forEach(function (el) { el.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (el) { io.observe(el); });
  }

  /* boot loader: draw the mark, then hand over to the page */
  function initBoot() {
    var boot = document.getElementById('boot');
    if (!boot) return;
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      boot.classList.add('done');
      setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 900);
    }
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('load', function () { setTimeout(finish, reduced ? 0 : 700); });
    setTimeout(finish, 2600);
  }

  /* lightbox for [data-full] buttons */
  function initLightbox() {
    var triggers = document.querySelectorAll('[data-full]');
    if (!triggers.length) return;
    var dlg = document.createElement('dialog');
    dlg.className = 'lightbox';
    dlg.setAttribute('aria-label', 'Image viewer');
    dlg.innerHTML = '<img alt=""><div class="lb-bar"><span class="lb-cap"></span>' +
      '<span style="display:flex;gap:8px;"><a class="btn small lb-open" target="_blank" rel="noopener noreferrer">Open original</a>' +
      '<button class="btn small lb-close" type="button">Close · Esc</button></span></div>';
    document.body.appendChild(dlg);
    var img = dlg.querySelector('img'), cap = dlg.querySelector('.lb-cap'), open = dlg.querySelector('.lb-open');
    dlg.querySelector('.lb-close').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    triggers.forEach(function (t) {
      t.addEventListener('click', function () {
        img.src = t.getAttribute('data-full');
        img.alt = t.getAttribute('data-alt') || '';
        cap.textContent = t.getAttribute('data-caption') || '';
        open.href = t.getAttribute('data-original') || t.getAttribute('data-full');
        if (typeof dlg.showModal === 'function') dlg.showModal();
        else window.open(open.href, '_blank', 'noopener');
      });
    });
  }

  function ready(fn) {
    if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn);
  }
  ready(function () { initWords(); initStagger(); initReveal(); initBoot(); initLightbox(); });
})();
