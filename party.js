// PARTY MODE: the room goes dark, a mirror ball drops from the ceiling, spins,
// and throws moving spots of light across the page. Everything stays clickable.
(function(){
  var btn = document.getElementById("partybtn");
  if (!btn) return;

  var css = document.createElement("style");
  css.textContent =
    ".party-dark{position:fixed;inset:0;z-index:-1;background:#000;opacity:0;transition:opacity .9s ease;pointer-events:none}" +
    ".party-dark.on{opacity:1}" +
    ".party-cv{position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:9000;pointer-events:none}";
  document.head.appendChild(css);

  var COLORS = ["255,255,255", "255,255,255", "255,122,217", "111,231,255", "255,210,63", "167,139,250", "124,255,150"];
  var dark = null, cv = null, ctx = null, running = false, on = false;
  var dpr = 1, vw = 0, vh = 0, drop = 0, rot = 0, last = 0, spots = [], tiles = [];

  function rand(a, b){ return a + Math.random() * (b - a); }

  function build(){
    spots = [];
    for (var i = 0; i < 90; i++) spots.push({
      lon: rand(0, Math.PI * 2), lat: rand(-.25, 1), r: rand(.6, 1.4),
      c: COLORS[Math.floor(Math.random() * COLORS.length)], tw: rand(0, 6)
    });
    tiles = [];
    var N = 9;
    for (var i = -N; i <= N; i++){
      var lat = i / (N + .5) * Math.PI / 2, n = Math.max(4, Math.round(Math.cos(lat) * 30));
      for (var j = 0; j < n; j++) tiles.push({lat: lat, lon: j / n * Math.PI * 2, n: n, s: Math.random() * 10});
    }
  }

  function size(){
    dpr = Math.min(2, window.devicePixelRatio || 1); vw = innerWidth; vh = innerHeight;
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function ease(p){ // drop, then a little bounce on the string
    if (p >= 1) return 1;
    var e = 1 - Math.pow(1 - p, 3);
    return e + Math.sin(p * Math.PI * 3) * (1 - p) * .08;
  }

  function frame(t){
    var dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    drop += (on ? 1 : -1.6) * dt / 2.2; drop = Math.max(0, Math.min(1, drop));
    rot += dt * .55;
    if (!on && drop <= 0){ teardown(); return; }
    ctx.clearRect(0, 0, vw, vh);

    var R = Math.max(26, Math.min(72, vw * .085)), hang = R + (vw < 700 ? 14 : Math.min(70, vh * .08));
    var cx = vw / 2, cy = -R - 30 + (hang + R + 30) * ease(drop);
    var sway = Math.sin(t / 900) * 2; cx += sway;
    var bright = Math.max(0, Math.min(1, (drop - .25) / .5)); // lights come up once the ball is down

    // light spots splayed around the room
    if (bright > 0){
      ctx.globalCompositeOperation = "lighter";
      spots.forEach(function(s){
        var a = s.lon + rot, sa = Math.sin(a), ca = Math.cos(a);
        if (ca < -.15) return; // pointing at the back wall
        var x = cx + sa * vw * .62, y = cy + s.lat * vh * .95 + (1 - ca) * 30;
        if (x < -40 || x > vw + 40 || y < -40 || y > vh + 40) return;
        var rad = (10 + 13 * s.r) * (.6 + .4 * ca), tw = .75 + .25 * Math.sin(t / 220 + s.tw);
        var al = .45 * bright * tw * Math.min(1, (ca + .15) * 3);
        var g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, "rgba(" + s.c + "," + al.toFixed(3) + ")");
        g.addColorStop(.55, "rgba(" + s.c + "," + (al * .55).toFixed(3) + ")");
        g.addColorStop(1, "rgba(" + s.c + ",0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(x, y, rad * (.55 + .45 * Math.abs(ca)), rad, 0, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalCompositeOperation = "source-over";
    }

    // string and cap
    ctx.strokeStyle = "#9aa0ad"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - sway, 0); ctx.lineTo(cx, cy - R - 6); ctx.stroke();
    ctx.fillStyle = "#4c4f58"; ctx.fillRect(cx - 6, cy - R - 8, 12, 8);
    ctx.fillStyle = "#8a8f9a"; ctx.fillRect(cx - 6, cy - R - 8, 12, 2);

    // glow
    if (bright > 0){
      var gl = ctx.createRadialGradient(cx, cy, R * .8, cx, cy, R * 2.2);
      gl.addColorStop(0, "rgba(220,230,255," + (.18 * bright).toFixed(3) + ")"); gl.addColorStop(1, "rgba(220,230,255,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, cy, R * 2.2, 0, Math.PI * 2); ctx.fill();
    }

    // the mirror ball
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#15161b"; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    var tileH = Math.PI * R / 19;
    tiles.forEach(function(tl){
      var a = tl.lon + rot, ca = Math.cos(a);
      if (ca <= 0) return;
      var cl = Math.cos(tl.lat), x = cx + R * cl * Math.sin(a), y = cy - R * Math.sin(tl.lat);
      var w = (Math.PI * 2 * R * cl / tl.n) * ca, h = tileH * Math.max(.25, cl);
      // light from the upper left
      var nx = cl * Math.sin(a), ny = -Math.sin(tl.lat), nz = cl * ca;
      var lit = Math.max(0, nx * -.45 + ny * -.5 + nz * .74);
      var v = 70 + lit * 150 + (Math.sin(t / 140 + tl.s * 7) > .97 ? 120 : 0);
      v = Math.min(255, Math.round(v));
      ctx.fillStyle = "rgb(" + v + "," + v + "," + Math.min(255, v + 12) + ")";
      ctx.fillRect(x - w / 2 + .5, y - h / 2 + .5, Math.max(.5, w - 1), Math.max(.5, h - 1));
    });
    var sh = ctx.createRadialGradient(cx - R * .35, cy - R * .4, R * .1, cx, cy, R);
    sh.addColorStop(0, "rgba(255,255,255,.18)"); sh.addColorStop(.6, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.55)");
    ctx.fillStyle = sh; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.restore();

    requestAnimationFrame(frame);
  }

  function setup(){
    if (!dark){
      dark = document.createElement("div"); dark.className = "party-dark"; dark.setAttribute("aria-hidden", "true");
      document.body.appendChild(dark);
    }
    if (!cv){
      cv = document.createElement("canvas"); cv.className = "party-cv"; cv.setAttribute("aria-hidden", "true");
      document.body.appendChild(cv); ctx = cv.getContext("2d");
      addEventListener("resize", onResize);
      build(); size();
    }
    requestAnimationFrame(function(){ dark.classList.add("on"); });
    if (!running){ running = true; last = performance.now(); requestAnimationFrame(frame); }
  }
  function onResize(){ if (cv) size(); }
  function teardown(){
    running = false;
    removeEventListener("resize", onResize);
    if (cv){ cv.remove(); cv = null; ctx = null; }
    if (dark){ dark.remove(); dark = null; }
  }

  btn.addEventListener("click", function(e){
    e.preventDefault();
    on = !on;
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    if (on) setup(); else if (dark) dark.classList.remove("on");
  });
})();
