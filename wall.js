// Rotating desktop wallpaper: the drawn hills plus photos, cross-dissolving every 3 seconds
(function(){
  var SLIDES = ["", "/img/wall/1.jpg", "/img/wall/2.jpg", "/img/wall/3.jpg", "/img/wall/4.jpg", "/img/wall/5.jpg", "/img/wall/6.jpg", "/img/wall/7.jpg", "/img/wall/8.jpg"];
  var HOLD = 3000, FADE = 1000;
  var css = document.createElement("style");
  css.textContent = ".wall{position:fixed;inset:0;z-index:-1;background:center/cover no-repeat;opacity:0;transition:opacity " + FADE + "ms ease;pointer-events:none}.wall.on{opacity:1}" +
    "@media (prefers-reduced-motion:reduce){.wall{transition:none}}";
  document.head.appendChild(css);
  var a = document.createElement("div"), b = document.createElement("div");
  a.className = b.className = "wall"; a.setAttribute("aria-hidden", "true"); b.setAttribute("aria-hidden", "true");
  document.body.insertBefore(b, document.body.firstChild); document.body.insertBefore(a, document.body.firstChild);
  var cache = {};
  function load(src, cb){
    if (!src || cache[src]) return cb();
    var im = new Image(); im.onload = im.onerror = function(){ cache[src] = true; cb(); }; im.src = src;
  }
  function set(el, src){ el.style.backgroundImage = src ? "url('" + src + "')" : "none"; }
  var i = 0, front = a, back = b;
  function next(){
    var n = (i + 1) % SLIDES.length;
    load(SLIDES[n], function(){
      set(back, SLIDES[n]);
      // the hills are the page background itself, so fading both layers out reveals them
      if (SLIDES[n]) back.classList.add("on");
      front.classList.remove("on");
      var t = front; front = back; back = t; i = n;
      load(SLIDES[(n + 1) % SLIDES.length], function(){});
      setTimeout(next, HOLD);
    });
  }
  load(SLIDES[1], function(){});
  setTimeout(next, HOLD);
})();
