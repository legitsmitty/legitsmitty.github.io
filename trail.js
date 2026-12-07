// Rainbow pixel cursor trail: chunky grid-snapped pixels that lag behind the cursor and fade out.
(function(){
  if (matchMedia("(pointer: coarse)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var G = 5;                    // pixel grid size (CSS px)
  var N = 26;                   // trail length
  var cv = document.createElement("canvas");
  cv.setAttribute("aria-hidden", "true");
  cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000";
  document.body.appendChild(cv);
  var ctx = cv.getContext("2d"), dpr = 1;
  function size(){ dpr = window.devicePixelRatio || 1; cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; }
  size(); addEventListener("resize", size);

  var mx = -999, my = -999, on = false, idle = 0, t = 0;
  var pts = []; for (var i = 0; i < N; i++) pts.push({x: -999, y: -999});
  var bits = [];                // loose pixels that shake off the trail and fall
  addEventListener("pointermove", function(e){
    if (!on){ pts.forEach(function(p){ p.x = e.clientX; p.y = e.clientY; }); }
    mx = e.clientX; my = e.clientY; on = true; idle = 0;
  }, {passive: true});
  document.addEventListener("pointerleave", function(){ on = false; });
  addEventListener("blur", function(){ on = false; });

  function snap(v){ return Math.round(v / G) * G; }
  var last = performance.now();
  function frame(now){
    var dt = Math.min(.05, (now - last) / 1000); last = now; t += dt; idle += dt;
    // head follows the cursor, every pixel after it follows the one ahead: a slow drag
    var k = 1 - Math.pow(.0005, dt), k2 = 1 - Math.pow(.004, dt);
    pts[0].x += (mx - pts[0].x) * k; pts[0].y += (my - pts[0].y) * k;
    for (var i = 1; i < N; i++){ pts[i].x += (pts[i-1].x - pts[i].x) * k2; pts[i].y += (pts[i-1].y - pts[i].y) * k2; }
    var moving = Math.hypot(pts[0].x - pts[N-1].x, pts[0].y - pts[N-1].y);
    if (on && moving > 6 && Math.random() < .6){
      var j = Math.floor(Math.random() * N);
      bits.push({x: pts[j].x, y: pts[j].y, vx: (Math.random() - .5) * 40, vy: 10 + Math.random() * 30, l: 1, h: (t * 140 + j * 16) % 360});
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, innerWidth, innerHeight);
    // fade the whole trail out a moment after the cursor stops
    var vis = on ? Math.max(0, Math.min(1, 1.6 - idle)) : 0;
    if (vis > 0 && moving > 2){
      // walk each link of the chain in grid steps so the ribbon has no gaps
      var seen = {};
      for (var n = N - 1; n >= 1; n--){
        var p = pts[n], q = pts[n-1], d = Math.hypot(q.x - p.x, q.y - p.y), steps = Math.max(1, Math.ceil(d / G));
        for (var st = 0; st < steps; st++){
          var u = st / steps, x = snap(p.x + (q.x - p.x) * u), y = snap(p.y + (q.y - p.y) * u);
          var f = 1 - (n - u) / N, s = f > .7 ? G * 2 : G, key = x + "," + y + "," + s;
          if (seen[key]) continue; seen[key] = 1;
          ctx.globalAlpha = vis * (.2 + .8 * f);
          ctx.fillStyle = "hsl(" + ((t * 140 + (n - u) * 16) % 360) + ",100%,60%)";
          ctx.fillRect(x - s/2 + G * 1.5, y - s/2 + G * 1.5, s, s);
        }
      }
    }
    bits.forEach(function(b){ b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 60 * dt; b.l -= dt * 1.4;
      ctx.globalAlpha = Math.max(0, b.l) * .9; ctx.fillStyle = "hsl(" + b.h + ",100%,65%)";
      ctx.fillRect(snap(b.x) + G, snap(b.y) + G, G, G); });
    bits = bits.filter(function(b){ return b.l > 0; });
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
