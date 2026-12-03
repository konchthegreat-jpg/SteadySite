/* color streak field — a slow aurora of brand-color light strands behind the hero */
(function () {
  var canvas = document.getElementById('streaks');
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;
  var COLORS = [
    [10, 132, 255], [100, 181, 255], [62, 193, 243],
    [120, 160, 255], [100, 210, 255], [40, 110, 220]
  ];
  var streaks = [];
  function resize() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
  }
  resize();
  window.addEventListener('resize', resize);
  for (var i = 0; i < 12; i++) {
    streaks.push({
      x: Math.random(), y: Math.random(),
      len: 0.10 + Math.random() * 0.22,
      ang: Math.PI * (0.62 + Math.random() * 0.5),
      sp: 0.010 + Math.random() * 0.028,
      c: COLORS[i % COLORS.length],
      w: 0.7 + Math.random() * 1.7,
      ph: Math.random() * 6.28,
      a: 0.08 + Math.random() * 0.14
    });
  }
  var t = 0, last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min((now - last) / 1000, 0.05); last = now;
    t += dt;
    var w = canvas.width, h = canvas.height;
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (var i = 0; i < streaks.length; i++) {
      var s = streaks[i];
      var x = ((s.x + t * s.sp) % 1.3 - 0.15) * w;
      var y = (s.y + Math.sin(t * 0.22 + s.ph) * 0.03) * h;
      var dx = Math.cos(s.ang) * s.len * w;
      var dy = Math.sin(s.ang) * s.len * h * 0.4;
      var alpha = s.a * (0.55 + 0.45 * Math.sin(t * 0.6 + s.ph));
      var grad = ctx.createLinearGradient(x - dx, y - dy, x + dx, y + dy);
      var c = s.c;
      grad.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      grad.addColorStop(0.5, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + alpha.toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = s.w;
      ctx.beginPath();
      ctx.moveTo(x - dx, y - dy);
      ctx.quadraticCurveTo(x, y + dy * 0.25, x + dx, y + dy);
      ctx.stroke();
    }
  }
  requestAnimationFrame(frame);
})();
