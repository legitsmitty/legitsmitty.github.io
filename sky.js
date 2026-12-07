// Desktop wallpaper: a pixel night sky with planets, twinkling stars, the odd shooting star,
// and a strip of grass along the bottom (just above the taskbar) with little critters going about their night.
(function(){
  var PX = 4;                                  // one art pixel = 4 screen pixels
  var TASKBAR = 34;                            // keep the grass showing above the taskbar
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var css = document.createElement("style");
  css.textContent = "body{background:#0b0a24 none !important}" +
    ".party-dark{z-index:-2 !important}" +   // party mode's blackout goes behind the sky, so the sky stays up during the party
    ".sky{position:fixed;left:0;top:0;z-index:-1;pointer-events:none;image-rendering:pixelated;image-rendering:crisp-edges}";
  document.head.appendChild(css);
  var cv = document.createElement("canvas"); cv.className = "sky"; cv.setAttribute("aria-hidden", "true");
  document.body.insertBefore(cv, document.body.firstChild);
  var ctx = cv.getContext("2d");

  // seeded random so the sky looks the same each time the window is resized
  function rng(seed){ return function(){ seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

  var W, H, ground, stars, back, crit, flies, shoot = null;
  function px(x, y, w, h, c){ ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

  // ---- sky, planets and grass are drawn once into a back buffer ----
  function build(){
    W = Math.ceil(innerWidth / PX); H = Math.ceil(innerHeight / PX);
    cv.width = W; cv.height = H; cv.style.width = W * PX + "px"; cv.style.height = H * PX + "px";
    ground = H - Math.ceil(TASKBAR / PX) - 9;  // top of the grass
    back = document.createElement("canvas"); back.width = W; back.height = H;
    var b = back.getContext("2d"), r = rng(7);
    function B(x, y, w, h, c){ b.fillStyle = c; b.fillRect(x, y, w, h); }

    // banded night sky, dithered between bands so it stays pixelly
    var bands = ["#0b0a24", "#12103a", "#1a1650", "#251c62", "#33246e", "#452c76"];
    for (var y = 0; y < ground; y++){
      var t = y / ground * (bands.length - 1), i = Math.floor(t), f = t - i;
      for (var x = 0; x < W; x++){
        var use = (f > .5 && ((x + y) % 2 === 0)) || f > .85 ? Math.min(i + 1, bands.length - 1) : i;
        B(x, y, 1, 1, bands[use]);
      }
    }

    // stars: little dots, a few brighter ones get a twinkle later
    stars = [];
    var n = Math.round(W * ground / 90);
    for (var s = 0; s < n; s++){
      var sx = Math.floor(r() * W), sy = Math.floor(r() * (ground - 4)), big = r() < .12;
      B(sx, sy, 1, 1, r() < .5 ? "#cfd4ff" : "#8f93c9");
      if (big) stars.push({x: sx, y: sy, p: r() * 6.28, sp: 1 + r() * 2});
    }

    // planets, placed relative to the screen so they land in open sky on phones too
    function planet(cx, cy, rad, c1, c2, c3){
      for (var yy = -rad; yy <= rad; yy++) for (var xx = -rad; xx <= rad; xx++){
        var d = xx * xx + yy * yy; if (d > rad * rad) continue;
        var shade = (xx + yy) / rad;                       // light from the top-left
        var c = shade > .55 ? c3 : shade > -.25 ? c2 : c1;
        if (shade > -.25 && shade <= .55 && Math.abs(Math.sin(yy * 1.3)) > .92) c = c3;   // faint bands
        B(cx + xx, cy + yy, 1, 1, c);
      }
    }
    function ring(cx, cy, rad, c, front){
      for (var a = 0; a < 6.28; a += .02){
        var rx = Math.round(Math.cos(a) * rad * 1.9), ry = Math.round(Math.sin(a) * rad * .45);
        if ((ry > 0) !== front) continue;
        if (!front && rx * rx + ry * ry < rad * rad) continue;
        B(cx + rx, cy + ry, 1, 1, c);
      }
    }
    var big = Math.max(7, Math.round(Math.min(W, H) * .07));
    var sx1 = Math.round(W * .78), sy1 = Math.round(ground * .26);
    ring(sx1, sy1, big, "#c9a86a", false);
    planet(sx1, sy1, big, "#7a5a3a", "#c99a5c", "#e8c98e");   // ringed one
    ring(sx1, sy1, big, "#e8d3a0", true);
    planet(Math.round(W * .16), Math.round(ground * .58), Math.max(4, Math.round(big * .55)), "#6b2430", "#b8483e", "#e07a5a"); // red one
    planet(Math.round(W * .52), Math.round(ground * .14), Math.max(3, Math.round(big * .38)), "#2a4f7a", "#4f86c0", "#9fd0f0"); // little blue one
    // crescent moon
    var mx = Math.round(W * .36), my = Math.round(ground * .4), mr = Math.max(4, Math.round(big * .6));
    for (var yy = -mr; yy <= mr; yy++) for (var xx = -mr; xx <= mr; xx++){
      if (xx * xx + yy * yy > mr * mr) continue;
      var ox = xx - Math.round(mr * .45), oy = yy + Math.round(mr * .2);
      if (ox * ox + oy * oy <= mr * mr) continue;
      B(mx + xx, my + yy, 1, 1, xx + yy < -mr * .5 ? "#fff6cf" : "#f2df9a");
    }

    // grass: dark ground, then ragged blades along the top edge, with a few flowers
    B(0, ground + 2, W, H - ground - 2, "#163a1f");
    B(0, ground + 4, W, H - ground - 4, "#0f2b17");
    for (var gx = 0; gx < W; gx++){
      var h = 1 + Math.floor(r() * 4);
      B(gx, ground + 2 - h, 1, h + 1, r() < .5 ? "#2f6b33" : "#24552a");
      if (r() < .25) B(gx, ground + 2 - h, 1, 1, "#4a8f45");
      if (r() < .02){ var fc = ["#ff8fb3", "#ffd23f", "#e9d5ff"][Math.floor(r() * 3)]; B(gx, ground - 3, 1, 1, fc); B(gx, ground - 2, 1, 2, "#2f6b33"); }
    }

    // critters walk along the grass
    var k = rng(3);
    crit = [
      {kind: "bunny",  x: W * .2,  dir: 1,  speed: 9,  hop: 0},
      {kind: "turtle", x: W * .65, dir: -1, speed: 1.5},
      {kind: "mouse",  x: W * .45, dir: 1,  speed: 6,  pause: 0},
      {kind: "possum", x: W * .85, dir: -1, speed: 3}
    ];
    if (W < 120) crit.splice(3, 1);
    flies = [];
    for (var q = 0; q < Math.max(5, Math.round(W / 40)); q++) flies.push({x: k() * W, y: ground - 3 - k() * 14, p: k() * 6.28, vx: (k() - .5) * 4});
  }

  // ---- critter sprites, facing right; "." is empty ----
  var SPR = {
    bunny: [[
      "....##..",
      "....#p#.",
      "....##..",
      ".#####..",
      "####e##.",
      "#######.",
      ".##..##."
    ], {"#": "#f1ece4", "p": "#f0a0b0", "e": "#1a1420"}],
    turtle: [[
      "...ggg.....",
      "..gGgGg....",
      ".gGgGgGg.hh",
      ".gggggggghe",
      "..l..l..l.."
    ], {"g": "#3f7a3a", "G": "#6aa84f", "h": "#8fbf6a", "e": "#1a1420", "l": "#8fbf6a"}],
    mouse: [[
      "...##.",
      "t####e",
      ".####."
    ], {"#": "#8a8090", "t": "#c48a9a", "e": "#1a1420"}],
    possum: [[
      "......##..",
      "t.#######e",
      "t########w",
      ".#.#..#.#."
    ], {"#": "#9a96a0", "t": "#d8b0b8", "e": "#1a1420", "w": "#f4efe2"}]
  };
  // dark outline first so the critters stand out against the grass, then the critter
  function sprite(name, x, y, flipX){
    var s = SPR[name], rows = s[0], pal = s[1], w = rows[0].length, j, i;
    x = Math.round(x); y = Math.round(y);
    function at(i, j){ return j >= 0 && j < rows.length && i >= 0 && i < w && rows[j][i] !== "."; }
    for (j = -1; j <= rows.length; j++) for (i = -1; i <= w; i++){
      if (at(i, j)) continue;
      if (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)) px(x + (flipX ? w - 1 - i : i), y + j, 1, 1, "#0b0a24");
    }
    for (j = 0; j < rows.length; j++) for (i = 0; i < w; i++){
      var ch = rows[j][i]; if (ch === ".") continue;
      px(x + (flipX ? w - 1 - i : i), y + j, 1, 1, pal[ch]);
    }
  }

  var last = 0, clock = 0;
  function frame(now){
    var dt = Math.min(.1, (now - last) / 1000 || 0); last = now; clock += dt;
    ctx.drawImage(back, 0, 0);

    // twinkles
    stars.forEach(function(s){
      var v = Math.sin(clock * s.sp + s.p);
      if (v > .3){ px(s.x, s.y, 1, 1, "#ffffff"); if (v > .85){ px(s.x - 1, s.y, 1, 1, "#8f93c9"); px(s.x + 1, s.y, 1, 1, "#8f93c9"); px(s.x, s.y - 1, 1, 1, "#8f93c9"); px(s.x, s.y + 1, 1, 1, "#8f93c9"); } }
    });

    // a shooting star every so often
    if (!shoot && Math.random() < dt / 9) shoot = {x: Math.random() * W * .7 + W * .2, y: Math.random() * ground * .35, t: 0};
    if (shoot){
      shoot.t += dt;
      for (var i = 0; i < 6; i++) px(shoot.x - shoot.t * 60 + i, shoot.y + shoot.t * 30 - i * .5, 1, 1, i === 0 ? "#ffffff" : "rgba(207,212,255," + (1 - i / 6) + ")");
      if (shoot.t > .8) shoot = null;
    }

    // critters
    crit.forEach(function(c){
      var w = SPR[c.kind][0][0].length, h = SPR[c.kind][0].length, y = ground + 3 - h, sp = c.speed;
      if (c.kind === "bunny"){ c.hop += dt * 5; var up = Math.max(0, Math.sin(c.hop)); y -= Math.round(up * 3); sp = up > 0 ? c.speed : 0; }
      if (c.kind === "mouse"){ if (c.pause > 0){ c.pause -= dt; sp = 0; } else if (Math.random() < dt / 3) c.pause = .6 + Math.random(); }
      c.x += c.dir * sp * dt;
      if (c.x < -w) { c.x = -w; c.dir = 1; }
      if (c.x > W)  { c.x = W;  c.dir = -1; }
      if (Math.random() < dt / 40) c.dir *= -1;   // change their minds now and then
      sprite(c.kind, c.x, y, c.dir < 0);
    });

    // fireflies blinking over the grass
    flies.forEach(function(f){
      f.x += f.vx * dt; f.y += Math.sin(clock * 1.7 + f.p) * dt * 2;
      if (f.x < 0) f.x = W; if (f.x > W) f.x = 0;
      var on = Math.sin(clock * 2.2 + f.p);
      if (on > .2){ px(f.x, f.y, 1, 1, "#fff58a"); if (on > .7){ px(f.x - 1, f.y, 1, 1, "rgba(255,245,138,.35)"); px(f.x + 1, f.y, 1, 1, "rgba(255,245,138,.35)"); px(f.x, f.y - 1, 1, 1, "rgba(255,245,138,.35)"); px(f.x, f.y + 1, 1, 1, "rgba(255,245,138,.35)"); } }
    });

    if (!reduce) requestAnimationFrame(frame);
  }

  build();
  var rt; addEventListener("resize", function(){ clearTimeout(rt); rt = setTimeout(function(){ build(); if (reduce) frame(0); }, 150); });
  if (reduce) frame(0); else requestAnimationFrame(frame);
})();
