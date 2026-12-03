/* Home: render the next funding dates from STEADY_DATA (single source of truth). */
(function () {
  'use strict';
  var D = window.STEADY_DATA;
  var host = document.getElementById('nextDeadlines');
  if (!D || !host) return;
  var now = new Date();
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function keyDate(g) {
    var st = D.statusOf(g, now);
    return st === 'upcoming' && g.opens ? g.opens : g.closes;
  }
  var items = D.grants
    .filter(function (g) { return D.statusOf(g, now) !== 'closed'; })
    .sort(function (a, b) { return new Date(keyDate(a)) - new Date(keyDate(b)); })
    .slice(0, 3);

  if (!items.length) {
    host.innerHTML = '<p style="font-size:14px;">No open or upcoming opportunities right now. See <a href="proposals.html#opportunities">all opportunities</a>.</p>';
    return;
  }
  host.innerHTML = '';
  items.forEach(function (g) {
    var st = D.statusOf(g, now);
    var iso = keyDate(g);
    var d = new Date(iso);
    /* show the calendar date in US Central time, the school's time zone */
    var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric' }).formatToParts(d);
    var m = +parts.find(function (p) { return p.type === 'month'; }).value;
    var day = parts.find(function (p) { return p.type === 'day'; }).value;
    var days = D.daysUntil(iso, now);
    var left;
    if (st === 'open') left = days <= 0 ? 'Due today' : (days === 1 ? 'Due in 1 day' : 'Due in ' + days + ' days');
    else if (g.applicationAvailable === false) left = 'Unconfirmed';
    else left = 'Opens in ' + days + ' days';
    var a = document.createElement('a');
    a.className = 'deadline-item';
    a.href = 'proposals.html#grant-' + g.id;
    a.innerHTML = '<span class="dd"><b>' + day + '</b><span>' + MONTHS[m - 1] + '</span></span>' +
      '<span class="nm"></span><span class="left"></span>';
    a.querySelector('.nm').textContent = g.org.replace(/ \(.*\)$/, '');
    var small = document.createElement('small');
    small.textContent = g.name + ' · ' + g.amountShort + (st === 'upcoming' ? ' · upcoming' : '');
    a.querySelector('.nm').appendChild(small);
    a.querySelector('.left').textContent = left;
    host.appendChild(a);
  });
})();
