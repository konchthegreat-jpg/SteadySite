/* STEADY film front page — boot status, mirrors the standalone site's inline loader */
(function () {
  'use strict';
  var el = document.createElement('div');
  el.id = 'boot-status';
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  window.__steady = function (msg) {
    if (el.dataset.err && String(msg).indexOf('ERROR') !== 0) return;
    if (String(msg).indexOf('ERROR') === 0) el.dataset.err = '1';
    el.textContent = 'STEADY \u00b7 ' + msg;
  };
  window.__steady('starting\u2026');
  window.addEventListener('error', function (e) {
    var m = (e && e.message) ? e.message : 'unknown error';
    if (e && e.target && e.target.tagName === 'SCRIPT') m = 'script failed: ' + (e.target.src || '');
    window.__steady('ERROR \u00b7 ' + m);
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    window.__steady('ERROR \u00b7 ' + ((r && (r.message || r.type)) || r || 'async failure'));
  });
})();
