/* Proposals page: renders grants, budget, timeline and sources from STEADY_DATA
   (assets/js/data.js, the single source of truth). No facts live in this file. */
(function () {
  'use strict';
  var D = window.STEADY_DATA;
  if (!D) return;
  var now = new Date();
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem('steady.' + key) || 'null');
      localStorage.setItem('steady.' + key, JSON.stringify(val));
    } catch (e) { return null; }
  }
  function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function shortDate(iso) { var d = new Date(iso); return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); }

  /* count-up: fast-then-slow, ends exactly on the true value; skipped for reduced motion */
  function countUp(el, target, format) {
    if (!el) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = format(target); return; }
    var t0 = performance.now(), ms = 800;
    function tick(t) {
      var k = Math.min(1, (t - t0) / ms);
      var e = 1 - Math.pow(1 - k, 3);
      el.textContent = format(Math.round(target * e));
      if (k < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* ---------------- grants ---------------- */
  var ICON = {
    open: '<svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><circle cx="6" cy="6" r="4"/></svg>',
    upcoming: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="6" cy="6" r="4.5"/><path d="M6 3.5V6l1.6 1"/></svg>',
    closed: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 3l6 6M9 3L3 9"/></svg>'
  };
  var LABEL = { open: 'Open', upcoming: 'Upcoming', closed: 'Closed' };
  var FLAG = { ai: 'notice risk', discrepancy: 'notice warn', unconfirmed: 'notice warn', fit: 'notice' };
  var FLAG_ICON = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17h.01"/></svg>';

  var grants = D.grants.map(function (g) { return { g: g, st: D.statusOf(g, now) }; });
  var order = { open: 0, upcoming: 1, closed: 2 };
  grants.sort(function (a, b) {
    if (order[a.st] !== order[b.st]) return order[a.st] - order[b.st];
    return new Date(a.g.closes || 0) - new Date(b.g.closes || 0);
  });

  function soonNote(x) {
    if (x.st === 'open' && x.g.closes) {
      var d = D.daysUntil(x.g.closes, now);
      if (d <= 0) return '<span class="soon">Closes today</span>';
      if (d <= 14) return '<span class="soon">' + d + (d === 1 ? ' day' : ' days') + ' left</span>';
    }
    if (x.st === 'upcoming' && x.g.opens && new Date(x.g.opens) > now) {
      return '<span class="soon" style="color:var(--cyan)">Opens ' + shortDate(x.g.opens) + '</span>';
    }
    return '';
  }

  function card(x) {
    var g = x.g, st = x.st;
    var flags = (g.flags || []).map(function (f) {
      return '<div class="' + (FLAG[f.kind] || 'notice') + '">' + FLAG_ICON + '<div>' + esc(f.text) + '</div></div>';
    }).join('');
    var links = (g.links || []).map(function (l) {
      return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + '</a>';
    });
    var canApply = st === 'open' && g.applicationAvailable !== false;
    var unconfirmed = (g.flags || []).some(function (f) { return f.kind === 'unconfirmed'; });
    var actions;
    if (canApply && !unconfirmed && g.links && g.links.length) {
      var target = g.links[g.links.length - 1];
      actions = '<a class="btn primary small" href="' + esc(target.url) + '" target="_blank" rel="noopener noreferrer">Official application page ↗</a>' +
        '<span class="note">Applications are completed by the eligible applicant on the official site.</span>';
    } else {
      actions = '<span class="note">' + (st === 'closed' ? 'This window is closed. No application link is shown.' :
        'Not open yet or not confirmed. No application link is shown until the organizer opens it.') + '</span>';
    }
    return '<article class="grant' + (st === 'closed' ? ' is-closed' : '') + '" data-status="' + st + '" id="grant-' + esc(g.id) + '">' +
      '<div class="grant-top"><div><div class="org">' + esc(g.org) + '</div><h3>' + esc(g.name) + '</h3></div>' +
      '<span class="badge ' + st + '">' + ICON[st] + LABEL[st] + '</span></div>' +
      '<div class="grant-facts">' +
        '<div><div class="k">Amount</div><div class="v">' + esc(g.amount) + '</div></div>' +
        '<div><div class="k">Deadline</div><div class="v">' + esc(g.deadlineText) + soonNote(x) + '</div></div>' +
        '<div><div class="k">Who applies</div><div class="v">' + esc(g.applicant) + '</div></div>' +
      '</div>' +
      (flags ? '<div class="flags">' + flags + '</div>' : '') +
      '<details><summary>Eligibility</summary><ul>' + g.eligibility.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></details>' +
      '<details><summary>Conditions</summary><ul>' + g.conditions.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></details>' +
      '<div class="grant-actions">' + actions + '</div>' +
      '<p class="note" style="margin:12px 0 0;font-size:12.5px;color:var(--fg-3);">Official page: ' + links.join(' · ') + '</p>' +
      '</article>';
  }

  var list = $('grantList');
  if (list) {
    list.innerHTML = grants.map(card).join('');
    list.querySelectorAll('.grant').forEach(function (el, i) { el.style.setProperty('--i', i); });
    var counts = { all: grants.length, open: 0, upcoming: 0, closed: 0 };
    grants.forEach(function (x) { counts[x.st]++; });
    document.querySelectorAll('[data-count]').forEach(function (el) { el.textContent = counts[el.getAttribute('data-count')]; });
    var empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.hidden = true;
    list.appendChild(empty);
    document.querySelectorAll('#grantFilter button').forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-f');
        document.querySelectorAll('#grantFilter button').forEach(function (o) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        var shown = 0;
        list.querySelectorAll('.grant').forEach(function (el) {
          var on = f === 'all' || el.getAttribute('data-status') === f;
          el.hidden = !on;
          if (on) shown++;
        });
        empty.hidden = shown > 0;
        empty.textContent = 'No ' + f + ' opportunities right now.';
      });
    });

    var openN = counts.open;
    if ($('tileOpen')) countUp($('tileOpen'), openN, function (n) { return String(n); });
    var next = grants.filter(function (x) { return x.st === 'open' && x.g.closes; })[0];
    if ($('tileNext')) {
      $('tileNext').innerHTML = next ? (MONTHS[new Date(next.g.closes).getMonth()] + ' ' + new Date(next.g.closes).getDate()) : '<small>none open</small>';
    }
  }

  /* ---------------- budget ---------------- */
  var B = D.budget;
  var body = $('budgetBody');
  if (body) {
    var saved = store('budget') || {};
    var vals = {};
    B.items.forEach(function (it) { vals[it.id] = typeof saved[it.id] === 'number' ? saved[it.id] : it.amount; });
    body.innerHTML = B.items.map(function (it) {
      return '<tr data-id="' + it.id + '"><td>' + esc(it.label) + '</td>' +
        '<td class="share"><span class="bar-track"><span class="bar-fill"></span></span><div class="pct"></div></td>' +
        '<td class="amt"><label class="sr-only" for="b-' + it.id + '" style="position:absolute;left:-9999px;">' + esc(it.label) + ' amount in dollars</label>' +
        '<input id="b-' + it.id + '" type="number" inputmode="numeric" min="0" step="5" value="' + vals[it.id] + '"></td></tr>';
    }).join('');

    function paint() {
      var total = 0;
      B.items.forEach(function (it) { total += vals[it.id]; });
      B.items.forEach(function (it) {
        var row = body.querySelector('tr[data-id="' + it.id + '"]');
        var pct = total ? vals[it.id] / total * 100 : 0;
        row.querySelector('.bar-fill').style.width = pct.toFixed(1) + '%';
        row.querySelector('.pct').textContent = pct.toFixed(0) + '% of total';
      });
      $('budgetTotal').textContent = money(total);
      if (!paint.counted) { paint.counted = true; countUp($('budgetTotal'), total, money); }
      var delta = $('budgetDelta');
      var diff = total - B.target;
      var inRange = total >= B.rangeLow && total <= B.rangeHigh;
      delta.className = 'delta' + (inRange ? '' : ' over');
      delta.textContent = diff === 0 ? 'Matches the ' + money(B.target) + ' plan.' :
        (diff > 0 ? money(diff) + ' over' : money(-diff) + ' under') + ' the ' + money(B.target) + ' plan' +
        (inRange ? ', still inside the ' + money(B.rangeLow) + ' to ' + money(B.rangeHigh) + ' range.' : ', outside the ' + money(B.rangeLow) + ' to ' + money(B.rangeHigh) + ' range.');
    }
    body.addEventListener('input', function (e) {
      var tr = e.target.closest('tr');
      if (!tr) return;
      var v = parseFloat(e.target.value);
      vals[tr.getAttribute('data-id')] = isFinite(v) && v >= 0 ? v : 0;
      store('budget', vals);
      paint();
    });
    $('budgetReset').addEventListener('click', function () {
      B.items.forEach(function (it) {
        vals[it.id] = it.amount;
        body.querySelector('#b-' + it.id).value = it.amount;
      });
      store('budget', vals);
      paint();
    });
    paint();
  }

  /* ---------------- timeline ---------------- */
  var tl = $('timelineList');
  if (tl) {
    var items = D.timeline.slice().sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    function dayOf(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
    var nextIdx = -1;
    items.forEach(function (t, i) { if (nextIdx < 0 && dayOf(t.end || t.date) >= today) nextIdx = i; });
    tl.innerHTML = items.map(function (t, i) {
      var d = dayOf(t.date);
      var label = t.fuzzy ? MONTHS[d.getMonth()] + '–' + MONTHS[dayOf(t.end).getMonth()] + ' ' + d.getFullYear() :
        MONTHS[d.getMonth()] + ' ' + d.getDate() + (t.end ? '–' + (dayOf(t.end).getMonth() === d.getMonth() ? '' : MONTHS[dayOf(t.end).getMonth()] + ' ') + dayOf(t.end).getDate() : '') + ', ' + d.getFullYear();
      var past = dayOf(t.end || t.date) < today;
      var cls = [past ? 'past' : '', i === nextIdx ? 'next' : '', t.confirmed ? '' : 'unconf'].join(' ').trim();
      var tags = [];
      if (i === nextIdx) tags.push('<span class="mini next">Next</span>');
      if (!t.confirmed) tags.push('<span class="mini unconf">Unconfirmed</span>');
      if (t.internal) tags.push('<span class="mini">Internal</span>');
      if (t.source) tags.push('<a class="mini" href="' + esc(t.source.url) + '" target="_blank" rel="noopener noreferrer">Source ↗</a>');
      return '<li class="' + cls + '"><span class="d">' + label + '</span><span class="pin" aria-hidden="true"></span>' +
        '<div class="t"><b>' + esc(t.label) + '</b><p>' + esc(t.detail) + '</p>' + (tags.length ? '<div class="tags">' + tags.join('') + '</div>' : '') + '</div></li>';
    }).join('');
  }

  /* ---------------- checklist ---------------- */
  var checks = store('checklist') || {};
  document.querySelectorAll('#checklist input[data-k]').forEach(function (cb) {
    var k = cb.getAttribute('data-k');
    cb.checked = !!checks[k];
    cb.addEventListener('change', function () { checks[k] = cb.checked; store('checklist', checks); });
  });

  /* ---------------- sources ---------------- */
  var sl = $('sourceList');
  if (sl) {
    sl.innerHTML = Object.keys(D.sources).map(function (k) {
      var s = D.sources[k];
      return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.label) + '</a>' +
        '<span class="chk">' + (s.checked ? 'Checked ' + esc(D.reviewed) : 'Not yet checked') + '</span></li>';
    }).join('') +
    '<li><a href="docs/steady-concept-evaluation.pdf">STEADY concept evaluation (team engineering log, PDF)</a><span class="chk">Internal</span></li>';
  }
})();
