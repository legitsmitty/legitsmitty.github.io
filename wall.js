// Rotating desktop wallpaper: photos only, cross-dissolving every 7 seconds
(function(){
  var SLIDES = []; for (var k = 1; k <= 27; k++) SLIDES.push("/img/wall/" + k + ".jpg");
  var HOLD = 7000, FADE = 1200;
  var css = document.createElement("style");
  css.textContent = "body{background:#14100c none !important}.wall{position:fixed;inset:0;z-index:-1;overflow:hidden;opacity:0;transition:opacity " + FADE + "ms ease;pointer-events:none}.wall.on{opacity:1}" +
    ".wall i{position:absolute;background-position:center;background-repeat:no-repeat}.wall .bg{inset:-40px;background-size:cover;filter:blur(22px) brightness(.62) saturate(1.1)}.wall .fg{inset:0;background-size:contain}" +
    "@media (prefers-reduced-motion:reduce){.wall{transition:none}}";
  document.head.appendChild(css);
  var a = document.createElement("div"), b = document.createElement("div");
  a.className = b.className = "wall"; a.innerHTML = b.innerHTML = '<i class="bg"></i><i class="fg"></i>'; a.setAttribute("aria-hidden", "true"); b.setAttribute("aria-hidden", "true");
  document.body.insertBefore(b, document.body.firstChild); document.body.insertBefore(a, document.body.firstChild);
  var cache = {};
  function load(src, cb){
    if (!src || cache[src]) return cb();
    var im = new Image(); im.onload = im.onerror = function(){ cache[src] = true; cb(); }; im.src = src;
  }
  function set(el, src){ var u = src ? "url('" + src + "')" : "none"; el.dataset.src = src; el.firstChild.style.backgroundImage = u; el.lastChild.style.backgroundImage = u; }
  var i = 0, front = a, back = b;
  function next(){
    var n = (i + 1) % SLIDES.length;
    load(SLIDES[n], function(){
      set(back, SLIDES[n]);
      back.classList.add("on");
      front.classList.remove("on");
      var t = front; front = back; back = t; i = n;
      load(SLIDES[(n + 1) % SLIDES.length], function(){});
      setTimeout(next, HOLD);
    });
  }
  // start on a random photo, shown as soon as it loads
  i = Math.floor(Math.random() * SLIDES.length);
  load(SLIDES[i], function(){ set(front, SLIDES[i]); front.classList.add("on"); load(SLIDES[(i + 1) % SLIDES.length], function(){}); setTimeout(next, HOLD); });
})();
