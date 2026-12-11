// Movable pieces: drag them anywhere, and now and then one gives a little shake
// so people know they can be moved.
(function(){
  var pieces = [].slice.call(document.querySelectorAll(".piece"));
  if (!pieces.length) return;
  var top = 10;
  var dragging = null;

  pieces.forEach(function(p){
    var img = p.querySelector("img");
    if (img){ img.draggable = false; }
    p.addEventListener("pointerdown", function(e){
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      var fixed = getComputedStyle(p).position === "fixed";
      var ex = fixed ? e.clientX : e.pageX, ey = fixed ? e.clientY : e.pageY;
      dragging = {p: p, id: e.pointerId, fixed: fixed, dx: ex - p.offsetLeft, dy: ey - p.offsetTop};
      p.style.zIndex = ++top;
      p.classList.add("held");
      p.classList.remove("shake");
      try { p.setPointerCapture(e.pointerId); } catch(err){}
    });
    p.addEventListener("pointermove", function(e){
      if (!dragging || dragging.p !== p || dragging.id !== e.pointerId) return;
      var fixed = dragging.fixed;
      var ex = fixed ? e.clientX : e.pageX, ey = fixed ? e.clientY : e.pageY;
      var maxX = (fixed ? innerWidth : document.documentElement.scrollWidth) - 30;
      var maxY = (fixed ? innerHeight : document.documentElement.scrollHeight) - 30;
      var x = Math.max(30 - p.offsetWidth, Math.min(maxX, ex - dragging.dx));
      var y = Math.max(30 - p.offsetHeight, Math.min(maxY, ey - dragging.dy));
      p.style.left = x + "px"; p.style.top = y + "px"; p.style.right = "auto";
    });
    function drop(e){
      if (!dragging || dragging.p !== p) return;
      p.classList.remove("held");
      dragging = null;
    }
    p.addEventListener("pointerup", drop);
    p.addEventListener("pointercancel", drop);
    p.addEventListener("animationend", function(){ p.classList.remove("shake"); });
  });

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  function shake(){
    var free = pieces.filter(function(p){ return !(dragging && dragging.p === p) && p.getClientRects().length > 0; });
    if (free.length){
      var p = free[Math.floor(Math.random() * free.length)];
      p.classList.remove("shake"); void p.offsetWidth; p.classList.add("shake");
    }
    setTimeout(shake, 6000 + Math.random() * 5000);
  }
  setTimeout(shake, 2200);
})();
