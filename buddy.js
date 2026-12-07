// Corner buddy: your character (or the default guy) in a little square in the bottom-right corner,
// killing time: smoking, blowing bubble gum, or snoring with Z's. Click it to open My Character.
(function(){
  var C = window.SmittyCloset; if (!C) return;
  var S = 3, ART = 32;                                   // 32x32 art pixels (head to waist), 3x
  var K = "#1a1420";
  var css = document.createElement("style");
  css.textContent =
    ".buddy{position:fixed;right:14px;bottom:46px;z-index:2147482000;width:" + (ART * S + 6) + "px;cursor:pointer;user-select:none;-webkit-user-select:none;border:0;padding:0;background:none}" +
    ".buddy canvas{display:block;width:" + ART * S + "px;height:" + ART * S + "px;image-rendering:pixelated;border:3px solid #0831d9;background:linear-gradient(#24104d,#3b1d73);box-shadow:2px 3px 0 rgba(0,0,0,.35)}" +
    ".buddy span{display:block;margin-top:3px;font:7px/1.4 'Press Start 2P',monospace;color:#fff;text-align:center;text-shadow:1px 1px 0 #000,-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".buddy b{display:block;font:7px/1.4 'Press Start 2P',monospace;color:#ffd23f;text-align:center;text-shadow:1px 1px 0 #000,-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000}" +
    ".buddy b[hidden]{display:none}" +
    ".buddy:hover canvas,.buddy:focus-visible canvas{border-color:#ffd23f;outline:none}" +
    "@media (max-width:699px){.buddy{display:none}}";
  document.head.appendChild(css);
  var el = document.createElement("button");
  el.type = "button"; el.className = "buddy"; el.title = "My Character";
  el.setAttribute("aria-label", "Your character. Open My Character");
  el.innerHTML = '<canvas width="' + ART * S + '" height="' + ART * S + '"></canvas><span>MAKE A CHARACTER</span><b hidden></b>';
  document.body.appendChild(el);
  el.addEventListener("click", function(){ var b = document.getElementById("chbtn"); if (b) b.click(); });
  var cv = el.querySelector("canvas"), ctx = cv.getContext("2d"), label = el.querySelector("span"), tok = el.querySelector("b");
  ctx.imageSmoothingEnabled = false;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  var outfit = C.clean({}), full = document.createElement("canvas");
  function setOutfit(o, name, tokens){
    outfit = C.clean(o || {}); C.render(full, outfit, 1);
    label.textContent = name ? name.toUpperCase() : "MAKE A CHARACTER";
    tok.hidden = !name; tok.textContent = (tokens || 0).toLocaleString("en-US") + (tokens === 1 ? " TOKEN" : " TOKENS");
  }
  window.addEventListener("smitty-outfit", function(e){ setOutfit(e.detail.outfit, e.detail.name, e.detail.tokens); });
  setOutfit(null, null);

  function P(x, y, c){ ctx.fillStyle = c; ctx.fillRect(Math.round(x) * S, Math.round(y) * S, S, S); }
  function eyesShut(){
    var f = outfit.face; if (f === "glasses" || f === "shades") return;     // eyes are behind the frames already
    var sk = C.SKIN[outfit.skin][0];
    P(13, 10, sk); P(13, 11, sk); P(18, 10, sk); P(18, 11, sk);
    P(12, 11, K); P(13, 11, K); P(18, 11, K); P(19, 11, K);
  }
  // a tiny pixel Z: 3x3 or 4x4
  function Z(x, y, n, c){ for (var i = 0; i < n; i++){ P(x + i, y, c); P(x + i, y + n - 1, c); P(x + n - 1 - i, y + i, c); } }

  // ---- what he's up to ----
  var DUR = {smoke: 6.5, gum: 5, snore: 7};
  var ACTS = ["smoke", "gum", "snore"], act = "idle", t = 0, dur = 2.5, last = 0, puffs = [], splat = [];
  function next(){
    // the Habit picked in My Character: one thing, or a little of everything
    var h = {smoke: "smoke", gum: "gum", sleepy: "snore"}[outfit.habit];
    if (act === "idle"){ act = h || ACTS[Math.floor(Math.random() * ACTS.length)]; dur = DUR[act]; }
    else { act = "idle"; dur = h ? .8 + Math.random() : 1.5 + Math.random() * 2; }
    t = 0; puffs = []; splat = [];
  }
  function frame(now){
    var dt = Math.min(.1, (now - (last || now)) / 1000); last = now;
    if (!reduce){ t += dt; if (t > dur) next(); }
    ctx.clearRect(0, 0, cv.width, cv.height);
    var bob = act === "snore" && Math.floor(t * 1.2) % 2 ? 1 : 0;          // slow sleepy breathing
    ctx.drawImage(full, 0, 0, ART, ART - bob, 0, bob * S, ART * S, (ART - bob) * S);
    ctx.save(); ctx.translate(0, bob * S);

    if (act === "idle" && (t % 2.6) < .14) eyesShut();                    // blink

    if (act === "smoke"){
      if (outfit.held !== "cig"){ P(17, 13, "#f4efe2"); P(18, 13, "#f4efe2"); P(19, 13, "#f4efe2"); P(20, 13, "#f4efe2"); }
      var drag = (t % 2.2) < .7;                                          // pull on it: the tip glows
      P(21, 13, drag ? "#ffd23f" : (Math.floor(t * 6) % 2 ? "#ff5a1f" : "#c8102e"));
      if (Math.random() < dt * 9) puffs.push({x: 21.5, y: 12, vx: (Math.random() - .3) * 2, vy: -4 - Math.random() * 2, l: 1.3});
      if ((t % 2.2) > .8 && (t % 2.2) < .8 + dt) for (var i = 0; i < 12; i++) puffs.push({x: 15 - Math.random(), y: 13, vx: -2 - Math.random() * 4, vy: -1 - Math.random() * 3, l: 1.5});   // exhale
    }
    if (act === "gum"){
      var g = t / dur;
      if (g < .3){ if (Math.floor(t * 5) % 2) { P(15, 13, "#ff7ab8"); P(16, 13, "#ff7ab8"); } }      // chew chew
      else if (g < .78){
        var r = 1 + (g - .3) / .48 * 4.5, cx = 15.5, cy = 14.5;
        for (var yy = Math.floor(cy - r); yy <= Math.ceil(cy + r); yy++) for (var xx = Math.floor(cx - r); xx <= Math.ceil(cx + r); xx++){
          var d = Math.hypot(xx - cx, yy - cy);
          if (d <= r) P(xx, yy, d > r - 1 ? "#d94f93" : "#ff7ab8");
        }
        P(cx - r * .45, cy - r * .45, "#ffd1e6");
      } else {
        if (!splat.length) for (var j = 0; j < 16; j++) splat.push([12 + Math.floor(Math.random() * 9), 9 + Math.floor(Math.random() * 8)]);
        if (g < .95) splat.forEach(function(p){ P(p[0], p[1], "#ff7ab8"); });
      }
    }
    if (act === "snore"){
      eyesShut(); P(15, 13, "#4a0b18"); P(16, 13, "#4a0b18");
      for (var z = 0; z < 3; z++){
        var k = ((t * .45) + z / 3) % 1;                                   // each Z drifts up and to the right
        if (t < z * .7) continue;
        Z(21 + k * 7, 9 - k * 10, k < .4 ? 3 : 4, "rgba(220,235,255," + (1 - k * .8).toFixed(2) + ")");
      }
    }
    puffs.forEach(function(p){ p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt * .55; if (p.l > 0) P(p.x, p.y, "rgba(225,225,238," + Math.min(.95, p.l).toFixed(2) + ")"); });
    puffs = puffs.filter(function(p){ return p.l > 0 && p.y > -2; });
    ctx.restore();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.smittyBuddy = {act: function(a, at){ act = a; t = at || 0; dur = (DUR[a] || 3) + 99; puffs = []; splat = []; if (DUR[a]) dur = DUR[a] + .001; }};
})();
