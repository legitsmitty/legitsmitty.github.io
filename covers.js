// Cover strip: session videos play right in their little rectangle; the strip pauses while one plays.
(function(){
  var st = document.createElement("style");
  st.textContent =
    ".covers a.vid{position:relative}" +
    ".covers a.vid img{width:calc(var(--cs) * 16 / 9)}" +
    ".covers a.vid .play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:34px;height:34px;border-radius:50%;background:rgba(20,18,15,.72);color:#fbfaf7;font-size:13px;line-height:34px;text-align:center;padding-left:2px;pointer-events:none}" +
    ".covers .vframe{position:relative;flex:none;width:calc(var(--cs) * 16 / 9);height:var(--cs);background:#000;border-radius:2px;box-shadow:0 2px 8px rgba(0,0,0,.18)}" +
    ".covers .vframe iframe{width:100%;height:100%;border:0;display:block;border-radius:2px}" +
    ".covers .vframe button{position:absolute;top:-2px;right:-2px;z-index:2;width:22px;height:22px;border-radius:50%;border:0;background:#1f1f1f;color:#fbfaf7;font:14px/22px monospace;cursor:pointer;padding:0}" +
    ".covers.playing .covers-track{animation-play-state:paused}" +
    ".covers .covers-cap{text-align:center;font-size:14px;line-height:1.5;color:#5a5650;min-height:1.5em;padding:0 14px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .15s ease}" +
    ".covers .covers-cap.off{opacity:0}";
  document.head.appendChild(st);
  var strip = document.querySelector(".covers");
  if (!strip) return;
  var open = null, cap = strip.querySelector(".covers-cap");
  function say(t){ if (!cap) return; if (t){ cap.textContent = t; cap.classList.remove("off"); } else cap.classList.add("off"); }
  say("");
  strip.addEventListener("mouseover", function(e){ var a = e.target.closest && e.target.closest("[data-cap]"); say(a ? a.dataset.cap : (open ? open.link.dataset.cap : "")); });
  strip.addEventListener("mouseleave", function(){ say(open ? open.link.dataset.cap : ""); });
  strip.addEventListener("focusin", function(e){ var a = e.target.closest && e.target.closest("[data-cap]"); if (a) say(a.dataset.cap); });
  function close(){
    if (!open) return;
    open.frame.replaceWith(open.link);
    open = null;
    strip.classList.remove("playing");
    say("");
  }
  strip.addEventListener("click", function(e){
    var a = e.target.closest && e.target.closest("a.vid");
    if (!a) return;
    e.preventDefault();
    close();
    var fr = document.createElement("div");
    fr.className = "vframe";
    fr.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + a.dataset.yt + '?autoplay=1&rel=0&playsinline=1" title="' + (a.dataset.cap || "").replace(/"/g, "&quot;") + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe><button type="button" aria-label="Close video">×</button>';
    fr.querySelector("button").addEventListener("click", close);
    a.replaceWith(fr);
    fr.dataset.cap = a.dataset.cap;
    open = {frame: fr, link: a};
    say(a.dataset.cap);
    strip.classList.add("playing");
  });
  addEventListener("keydown", function(e){ if (e.key === "Escape") close(); });
})();
