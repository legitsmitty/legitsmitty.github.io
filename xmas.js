// CHRISTMAS: a pixel string of blinking lights along the top of the desktop,
// and a pixel Christmas tree you can drag around (it finds an empty spot on load).
(function(){
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var S = 3; // one art pixel = 3 screen pixels

  var css = document.createElement("style");
  css.textContent =
    ".xm-lights{position:fixed;left:0;top:0;width:100vw;height:66px;z-index:40;pointer-events:none;image-rendering:pixelated;image-rendering:crisp-edges}" +
    ".xm-tree{position:fixed;z-index:30;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;image-rendering:pixelated;image-rendering:crisp-edges;" +
      "filter:drop-shadow(2px 3px 2px rgba(0,0,0,.45))}" +
    ".xm-tree.drag{cursor:grabbing}" +
    "@media (max-width:700px){.xm-lights{position:absolute}.xm-tree{order:5;width:90px !important;height:130px !important;position:relative;display:block;margin:12px auto 0;left:auto !important;top:auto !important}}";
  document.head.appendChild(css);

  var BULBS = [[255,59,59],[64,220,90],[70,140,255],[255,210,63],[255,140,40],[220,90,255]];
  function rgb(c, k){ return "rgb(" + Math.round(c[0]*k) + "," + Math.round(c[1]*k) + "," + Math.round(c[2]*k) + ")"; }

  // ---------- lights ----------
  var lc = document.createElement("canvas"); lc.className = "xm-lights"; lc.setAttribute("aria-hidden", "true");
  var lx = lc.getContext("2d"), bulbs = [], wire = [], LW = 0, LH = 22;
  function buildLights(){
    LW = Math.ceil(innerWidth / S); lc.width = LW; lc.height = LH; lc.style.height = (LH * S) + "px";
    bulbs = []; wire = [];
    var span = 46, hooks = Math.max(2, Math.round(LW / span)); span = LW / hooks;
    for (var x = 0; x < LW; x++){
      var u = (x % span) / span, sag = 2 + Math.round(Math.sin(u * Math.PI) * 9);
      wire.push(sag);
    }
    var n = 0;
    for (var x = 5; x < LW - 2; x += 8){
      bulbs.push({x: x, y: wire[x] + 1, c: BULBS[n % BULBS.length], ph: n % 3});
      n++;
    }
  }
  var tick = 0;
  function drawLights(){
    lx.clearRect(0, 0, LW, LH);
    // wire
    lx.fillStyle = "#14421f";
    for (var x = 0; x < LW; x++){ lx.fillRect(x, wire[x], 1, 1); if (x && Math.abs(wire[x] - wire[x-1]) > 1) lx.fillRect(x, Math.min(wire[x], wire[x-1]) + 1, 1, Math.abs(wire[x] - wire[x-1]) - 1); }
    // hooks at the top of each scallop
    bulbs.forEach(function(b){
      var lit = reduce ? true : ((b.ph + tick) % 3 !== 0);
      var c = b.c, x = b.x, y = b.y;
      // socket
      lx.fillStyle = "#2f6b37"; lx.fillRect(x, y, 2, 2);
      if (lit){
        // glow
        lx.fillStyle = "rgba(" + c[0] + "," + c[1] + "," + c[2] + ",.22)";
        lx.fillRect(x - 2, y + 1, 6, 7); lx.fillRect(x - 1, y, 4, 9);
        lx.fillStyle = "rgba(" + c[0] + "," + c[1] + "," + c[2] + ",.35)";
        lx.fillRect(x - 1, y + 2, 4, 5);
      }
      // bulb
      lx.fillStyle = rgb(c, lit ? 1 : .38); lx.fillRect(x, y + 2, 2, 4); lx.fillRect(x - (lit ? 0 : 0), y + 3, 2, 2);
      lx.fillStyle = rgb(c, lit ? 1 : .3); lx.fillRect(x, y + 6, 2, 1);
      if (lit){ lx.fillStyle = "rgba(255,255,255,.85)"; lx.fillRect(x, y + 3, 1, 1); }
    });
  }

  // ---------- tree ----------
  var TW = 40, TH = 58;
  var tc = document.createElement("canvas"); tc.className = "xm-tree"; tc.width = TW; tc.height = TH;
  tc.style.width = (TW * S) + "px"; tc.style.height = (TH * S) + "px";
  tc.setAttribute("role", "img"); tc.setAttribute("aria-label", "Pixel Christmas tree"); tc.title = "Drag me";
  var tx = tc.getContext("2d");
  // tree shape: three tiers, rows of [left, right]
  var rows = [], cx = 20;
  function tier(y0, y1, w0, w1){ for (var y = y0; y <= y1; y++){ var w = Math.round(w0 + (w1 - w0) * (y - y0) / (y1 - y0)); rows[y] = [cx - w, cx + w - 1]; } }
  tier(7, 18, 1, 9); tier(16, 30, 4, 13); tier(27, 44, 6, 17);
  var lightsOnTree = [], ornaments = [];
  (function(){
    // garland of lights: diagonal swoops
    var seed = 7; function rnd(){ seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var y = 10; y <= 43; y += 1){
      var r = rows[y]; if (!r) continue;
      if (y % 5 === 1){ for (var x = r[0] + 1; x < r[1]; x += 3) lightsOnTree.push({x: x, y: y + Math.round((x - r[0]) / 6), c: BULBS[Math.floor(rnd() * BULBS.length)], ph: Math.floor(rnd() * 3)}); }
    }
    lightsOnTree = lightsOnTree.filter(function(l){ var r = rows[l.y]; return r && l.x > r[0] && l.x < r[1]; });
    [[16,14,0],[23,21,3],[13,25,5],[27,29,1],[10,37,2],[21,34,4],[30,40,0],[17,41,3]].forEach(function(o){ ornaments.push({x:o[0], y:o[1], c:BULBS[o[2]]}); });
  })();
  function drawTree(){
    tx.clearRect(0, 0, TW, TH);
    // trunk
    tx.fillStyle = "#5a3418"; tx.fillRect(17, 45, 6, 6); tx.fillStyle = "#3e2210"; tx.fillRect(21, 45, 2, 6);
    // needles, shaded: darker on the right, lighter edge on the left
    for (var y = 0; y < rows.length; y++){
      var r = rows[y]; if (!r) continue;
      for (var x = r[0]; x <= r[1]; x++){
        var edge = x === r[0] || x === r[1], right = x > cx + (r[1] - r[0]) * .15;
        var c = edge ? "#0d4a22" : right ? "#11642c" : "#1b8a3c";
        if (!edge && ((x * 7 + y * 3) % 11 === 0)) c = "#29a84b"; // little highlights
        tx.fillStyle = c; tx.fillRect(x, y, 1, 1);
      }
    }
    // snow on the tier tips
    tx.fillStyle = "#eaf6ff";
    [[18,10],[44,9]].forEach(function(){});
    [[rows[18][0], 18], [rows[18][1], 18], [rows[30][0], 30], [rows[30][1], 30], [rows[44][0], 44], [rows[44][1], 44]].forEach(function(p){ tx.fillRect(p[0], p[1], 1, 1); });
    // ornaments
    ornaments.forEach(function(o){
      tx.fillStyle = rgb(o.c, .75); tx.fillRect(o.x, o.y, 2, 2);
      tx.fillStyle = "rgba(255,255,255,.8)"; tx.fillRect(o.x, o.y, 1, 1);
    });
    // twinkling lights
    lightsOnTree.forEach(function(l){
      var lit = reduce ? true : ((l.ph + tick) % 3 !== 1);
      tx.fillStyle = lit ? rgb(l.c, 1) : rgb(l.c, .35); tx.fillRect(l.x, l.y, 1, 1);
      if (lit){ tx.fillStyle = "rgba(" + l.c.join(",") + ",.35)"; tx.fillRect(l.x - 1, l.y, 1, 1); tx.fillRect(l.x + 1, l.y, 1, 1); tx.fillRect(l.x, l.y - 1, 1, 1); tx.fillRect(l.x, l.y + 1, 1, 1); }
    });
    // star
    var on = reduce || tick % 2 === 0;
    tx.fillStyle = on ? "#ffe066" : "#ffcf2e";
    tx.fillRect(19, 1, 2, 7); tx.fillRect(16, 3, 8, 2); tx.fillRect(17, 5, 2, 2); tx.fillRect(21, 5, 2, 2); tx.fillRect(18, 2, 4, 4);
    tx.fillStyle = "#fff8c4"; tx.fillRect(19, 3, 1, 1);
    if (on){ tx.fillStyle = "rgba(255,224,102,.35)"; tx.fillRect(15, 0, 1, 1); tx.fillRect(24, 0, 1, 1); tx.fillRect(15, 7, 1, 1); tx.fillRect(24, 7, 1, 1); }
    // presents
    function box(x, y, w, h, c, rib){ tx.fillStyle = c; tx.fillRect(x, y, w, h); tx.fillStyle = rib; tx.fillRect(x + Math.floor(w/2), y, 1, h); tx.fillRect(x, y + Math.floor(h/2), w, 1); tx.fillRect(x + Math.floor(w/2) - 1, y - 1, 3, 1); }
    box(6, 50, 9, 7, "#c62828", "#ffd23f");
    box(25, 48, 8, 9, "#1e5bd8", "#ffffff");
    box(15, 52, 7, 5, "#7b2cbf", "#7cf27c");
  }

  // drag the tree anywhere
  (function(){
    var dx = 0, dy = 0, on = false;
    tc.addEventListener("pointerdown", function(e){
      if (getComputedStyle(tc).position !== "fixed" || e.button !== 0) return;
      var r = tc.getBoundingClientRect(); dx = e.clientX - r.left; dy = e.clientY - r.top; on = true;
      tc.classList.add("drag"); tc.setPointerCapture(e.pointerId); e.preventDefault();
    });
    tc.addEventListener("pointermove", function(e){ if (!on) return; place(e.clientX - dx, e.clientY - dy); });
    function end(){ on = false; tc.classList.remove("drag"); }
    tc.addEventListener("pointerup", end); tc.addEventListener("pointercancel", end);
  })();
  function place(x, y){
    var w = TW * S, h = TH * S;
    x = Math.max(0, Math.min(x, innerWidth - w)); y = Math.max(0, Math.min(y, innerHeight - 34 - h));
    tc.style.left = x + "px"; tc.style.top = y + "px";
  }
  // find the emptiest spot on the desktop: least overlap with windows and icons
  function findSpot(){
    var w = TW * S, h = TH * S, vw = innerWidth, vh = innerHeight - 34;
    var blocks = [];
    document.querySelectorAll(".xp").forEach(function(el){ if (el.hidden || el.classList.contains("min")) return; var r = el.getBoundingClientRect(); if (r.width) blocks.push(r); });
    document.querySelectorAll(".icons .icon").forEach(function(el){ var r = el.getBoundingClientRect(); if (r.width) blocks.push(r); });
    var best = null;
    for (var y = vh - h - 6; y >= 70; y -= 16){
      for (var x = 8; x <= vw - w - 8; x += 16){
        var ov = 0;
        blocks.forEach(function(r){
          var ix = Math.max(0, Math.min(x + w, r.right) - Math.max(x, r.left)), iy = Math.max(0, Math.min(y + h, r.bottom) - Math.max(y, r.top));
          ov += ix * iy;
        });
        var score = ov + (vh - h - y) * 2; // prefer standing on the floor
        if (!best || score < best.s) best = {x: x, y: y, s: score};
      }
    }
    return best || {x: 8, y: vh - h - 6};
  }

  function mount(){
    document.body.appendChild(lc);
    buildLights(); drawLights(); drawTree();
    if (document.documentElement.clientWidth <= 700){
      // phones: the tree goes under the app icons so the apps are what you see first
      var desk = document.querySelector(".desk"); (desk || document.body).appendChild(tc);
    } else {
      document.body.appendChild(tc);
      var s = findSpot(); place(s.x, s.y);
    }
    addEventListener("resize", function(){ buildLights(); drawLights(); if (getComputedStyle(tc).position === "fixed") place(tc.offsetLeft, tc.offsetTop); });
    if (!reduce) setInterval(function(){ tick++; drawLights(); drawTree(); }, 600);
  }
  // let the windows finish arranging first
  if (document.readyState === "complete") setTimeout(mount, 50); else addEventListener("load", function(){ setTimeout(mount, 50); });
})();
