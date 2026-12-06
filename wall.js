// Rotating desktop wallpaper: photos only, cross-dissolving every 7 seconds.
// On wide screens a tall photo is shown between two other tall photos.
(function(){
  var N = 27, TALL = [9, 10, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 25, 27];
  var SLIDES = []; for (var k = 1; k <= N; k++) SLIDES.push(k);
  var HOLD = 7000, FADE = 1200;
  function src(n){ return "/img/wall/" + n + ".jpg"; }
  function isTall(n){ return TALL.indexOf(n) >= 0; }
  function wide(){ return innerWidth / innerHeight > 1.15; }
  var css = document.createElement("style");
  css.textContent = "body{background:#14100c none !important}" +
    ".wall{position:fixed;inset:0;z-index:-1;overflow:hidden;opacity:0;transition:opacity " + FADE + "ms ease;pointer-events:none}.wall.on{opacity:1}" +
    ".wall i{position:absolute;background-position:center;background-repeat:no-repeat}" +
    ".wall .bg{inset:-40px;background-size:cover;filter:blur(22px) brightness(.62) saturate(1.1)}" +
    ".wall .fg{inset:0;background-size:contain}" +
    ".wall .tri{position:absolute;inset:0;display:none;gap:6px;background:#0b0907}.wall.three .tri{display:flex}.wall.three .fg,.wall.three .bg{display:none}" +
    ".wall .tri b{flex:1;background:center/cover no-repeat}" +
    "@media (prefers-reduced-motion:reduce){.wall{transition:none}}";
  document.head.appendChild(css);
  function mk(){
    var d = document.createElement("div"); d.className = "wall"; d.setAttribute("aria-hidden", "true");
    d.innerHTML = '<i class="bg"></i><i class="fg"></i><div class="tri"><b></b><b></b><b></b></div>';
    document.body.insertBefore(d, document.body.firstChild); return d;
  }
  var a = mk(), b = mk();
  var cache = {};
  function load(list, cb){
    var left = list.length; if (!left) return cb();
    list.forEach(function(n){
      if (cache[n]) { if (--left === 0) cb(); return; }
      var im = new Image(); im.onload = im.onerror = function(){ cache[n] = true; if (--left === 0) cb(); }; im.src = src(n);
    });
  }
  function pickSides(n){
    var pool = TALL.filter(function(t){ return t !== n; }), out = [];
    while (out.length < 2 && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  }
  // a plan is [photo] or [left, middle, right]
  function plan(n){ if (isTall(n) && wide()){ var s = pickSides(n); return [s[0], n, s[1]]; } return [n]; }
  function set(el, p){
    var mid = p.length === 3 ? p[1] : p[0], u = "url('" + src(mid) + "')";
    el.children[0].style.backgroundImage = u; el.children[1].style.backgroundImage = u;
    el.classList.toggle("three", p.length === 3);
    if (p.length === 3){
      var bs = el.children[2].children;
      for (var i = 0; i < 3; i++) bs[i].style.backgroundImage = "url('" + src(p[i]) + "')";
    }
    el.dataset.src = p.join(",");
  }
  var i = Math.floor(Math.random() * SLIDES.length), front = a, back = b;
  function next(){
    var n = (i + 1) % SLIDES.length, p = plan(SLIDES[n]);
    load(p, function(){
      set(back, p); back.classList.add("on"); front.classList.remove("on");
      var t = front; front = back; back = t; i = n;
      load([SLIDES[(n + 1) % SLIDES.length]], function(){});
      setTimeout(next, HOLD);
    });
  }
  var first = plan(SLIDES[i]);
  load(first, function(){ set(front, first); front.classList.add("on"); load([SLIDES[(i + 1) % SLIDES.length]], function(){}); setTimeout(next, HOLD); });
})();
