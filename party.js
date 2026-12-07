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
  var off = document.createElement("canvas"), octx = off.getContext("2d"), lo = document.createElement("canvas"), lctx = lo.getContext("2d"), TN = 6; // TN: tile rows per half, fewer = chunkier

  function rand(a, b){ return a + Math.random() * (b - a); }

  function build(){
    spots = [];
    for (var i = 0; i < 90; i++) spots.push({
      lon: rand(0, Math.PI * 2), lat: rand(-.25, 1), r: rand(.6, 1.4),
      c: COLORS[Math.floor(Math.random() * COLORS.length)], tw: rand(0, 6)
    });
    tiles = [];
    for (var i = -TN; i <= TN; i++){
      var lat = i / (TN + .5) * Math.PI / 2, n = Math.max(4, Math.round(Math.cos(lat) * 20));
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

    // light spots splayed around the room, drawn on a coarse grid so they come out as pixel blobs
    if (bright > 0){
      var Q = 6, lw = Math.ceil(vw / Q), lh = Math.ceil(vh / Q);
      if (lo.width !== lw || lo.height !== lh){ lo.width = lw; lo.height = lh; }
      lctx.globalCompositeOperation = "source-over"; lctx.clearRect(0, 0, lw, lh);
      lctx.globalCompositeOperation = "lighter";
      spots.forEach(function(s){
        var a = s.lon + rot, sa = Math.sin(a), ca = Math.cos(a);
        if (ca < -.15) return; // pointing at the back wall
        var x = cx + sa * vw * .62, y = cy + s.lat * vh * .95 + (1 - ca) * 30;
        if (x < -40 || x > vw + 40 || y < -40 || y > vh + 40) return;
        var rad = (10 + 13 * s.r) * (.6 + .4 * ca), tw = .75 + .25 * Math.sin(t / 220 + s.tw);
        var al = .45 * bright * tw * Math.min(1, (ca + .15) * 3);
        var gx = Math.round(x / Q), gy = Math.round(y / Q), rx = rad * (.55 + .45 * Math.abs(ca)) / Q, ry = rad / Q;
        // two flat rings: dim outer, bright core
        [[1, al * .5], [.55, al]].forEach(function(ring){
          var ex = Math.max(1, rx * ring[0]), ey = Math.max(1, ry * ring[0]), my = Math.ceil(ey);
          lctx.fillStyle = "rgba(" + s.c + "," + ring[1].toFixed(3) + ")";
          for (var yy = -my; yy <= my; yy++){
            var half = Math.round(ex * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ey * ey))));
            if (half < 1 && Math.abs(yy) > 0) continue;
            lctx.fillRect(gx - half, gy + yy, half * 2 + 1, 1);
          }
        });
      });
      ctx.globalCompositeOperation = "lighter";
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(lo, 0, 0, lw * Q, lh * Q);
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

    // the mirror ball, drawn small and blown up with hard edges so it reads as pixel art
    var P = Math.max(3, Math.round(R / 13)), r = Math.round(R / P), S = r * 2 + 2, o = r + 1;
    if (off.width !== S){ off.width = S; off.height = S; }
    octx.clearRect(0, 0, S, S);
    octx.fillStyle = "#15161b"; octx.fillRect(0, 0, S, S);
    var tileH = Math.PI * r / (TN * 2 + 1);
    tiles.forEach(function(tl){
      var a = tl.lon + rot, ca = Math.cos(a);
      if (ca <= 0) return;
      var cl = Math.cos(tl.lat), x = o + r * cl * Math.sin(a), y = o - r * Math.sin(tl.lat);
      var w = (Math.PI * 2 * r * cl / tl.n) * ca, h = tileH * Math.max(.25, cl);
      // light from the upper left
      var nx = cl * Math.sin(a), ny = -Math.sin(tl.lat), nz = cl * ca;
      var lit = Math.max(0, nx * -.45 + ny * -.5 + nz * .74);
      var v = 60 + lit * 165 + (Math.sin(t / 140 + tl.s * 7) > .97 ? 140 : 0);
      v = Math.min(255, Math.round(v / 32) * 32); // a few flat shades, no smooth ramps
      octx.fillStyle = "rgb(" + v + "," + v + "," + Math.min(255, v + 16) + ")";
      var tw = Math.max(1, Math.round(w) - (w >= 2.5 ? 1 : 0)), th = Math.max(1, Math.round(h) - (h >= 2.5 ? 1 : 0));
      octx.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), tw, th);
    });
    // hard circular edge plus a stepped dark rim and one bright highlight pixel
    var img = octx.getImageData(0, 0, S, S), d = img.data;
    for (var py = 0; py < S; py++) for (var px = 0; px < S; px++){
      var dx = px + .5 - o, dy = py + .5 - o, dd = Math.sqrt(dx * dx + dy * dy), k = (py * S + px) * 4;
      if (dd > r){ d[k + 3] = 0; continue; }
      d[k + 3] = 255;
      if (dd > r - 1){ d[k] = 26; d[k + 1] = 20; d[k + 2] = 32; }
      else if (dd > r * .78 && dx + dy > 0){ d[k] *= .55; d[k + 1] *= .55; d[k + 2] *= .6; }
    }
    var hx = Math.round(o - r * .4), hy = Math.round(o - r * .45), hk = (hy * S + hx) * 4;
    d[hk] = d[hk + 1] = d[hk + 2] = 255;
    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, Math.round(cx - o * P), Math.round(cy - o * P), S * P, S * P);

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
    try { localStorage.setItem("smittyParty", on ? "on" : "off"); } catch(err){}
  });

  // On by default. Stays off for visitors who turned it off before, or whose device asks for less motion.
  var saved = null; try { saved = localStorage.getItem("smittyParty"); } catch(err){}
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (saved !== "off" && !calm){ on = true; btn.setAttribute("aria-pressed", "true"); setup(); }
})();
