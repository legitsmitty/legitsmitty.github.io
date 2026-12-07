// Movable desktop icons: drag any icon anywhere on the desktop. Each visitor's layout is remembered
// in their browser. A plain click still opens the icon. Phones keep the normal grid.
(function(){
  var ul = document.querySelector(".icons ul");
  if (!ul) return;
  var KEY = "smittyIconSpots", BAR = 34;
  var css = document.createElement("style");
  css.textContent =
    ".icons ul.free{display:block}" +
    ".icons ul.free .icon{position:fixed;z-index:10;margin:0;touch-action:none}" +
    ".icons ul.free .icon.dragging{z-index:45;opacity:.85;cursor:grabbing}" +
    ".icons ul.free .icon.dragging .lbl{background:#316ac5}";
  document.head.appendChild(css);

  var lis = [].slice.call(ul.querySelectorAll(":scope > .icon"));
  function keyOf(li){
    var el = li.querySelector("a,button"), lbl = li.querySelector(".lbl");
    return (el && el.id) || (lbl && lbl.textContent.trim()) || "";
  }
  function load(){ try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch(e){ return {}; } }
  function save(m){ try { localStorage.setItem(KEY, JSON.stringify(m)); } catch(e){} }
  var spots = load();

  function clamp(x, y, w, h){
    var vw = document.documentElement.clientWidth, vh = window.innerHeight - BAR;
    return [Math.max(0, Math.min(x, vw - w)), Math.max(0, Math.min(y, vh - h))];
  }
  // Measure where the grid puts every icon, then pin them there (or where the visitor left them)
  function layout(){
    // phones and tablets keep the normal grid: only a mouse-and-keyboard desktop gets movable icons
    if (document.documentElement.clientWidth <= 700 || !(window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches)){
      ul.classList.remove("free");
      lis.forEach(function(li){ li.style.left = li.style.top = ""; });
      return;
    }
    ul.classList.remove("free");
    lis.forEach(function(li){ li.style.left = li.style.top = ""; });
    var home = lis.map(function(li){ var r = li.getBoundingClientRect(); return {x: r.left, y: r.top, w: r.width, h: r.height}; });
    ul.classList.add("free");
    lis.forEach(function(li, i){
      var s = spots[keyOf(li)], h = home[i], p = s ? clamp(s[0], s[1], h.w, h.h) : [h.x, h.y];
      li.style.left = p[0] + "px"; li.style.top = p[1] + "px";
    });
  }

  // Dragging: a press that moves more than a few pixels is a drag; the click after it is swallowed
  var drag = null, justDragged = false;
  lis.forEach(function(li){
    li.addEventListener("pointerdown", function(e){
      if (!ul.classList.contains("free") || e.button !== 0) return;
      var r = li.getBoundingClientRect();
      drag = {li: li, id: e.pointerId, sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, on: false};
    });
    li.addEventListener("click", function(e){
      if (justDragged){ e.preventDefault(); e.stopImmediatePropagation(); justDragged = false; }
    }, true);
    li.addEventListener("dragstart", function(e){ e.preventDefault(); });
  });
  document.addEventListener("pointermove", function(e){
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on){
      if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) < 6) return;
      drag.on = true; drag.li.classList.add("dragging");
      try { drag.li.setPointerCapture(e.pointerId); } catch(err){}
    }
    var p = clamp(e.clientX - drag.dx, e.clientY - drag.dy, drag.w, drag.h);
    drag.li.style.left = p[0] + "px"; drag.li.style.top = p[1] + "px";
    e.preventDefault();
  });
  function end(e){
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (drag.on){
      drag.li.classList.remove("dragging");
      spots[keyOf(drag.li)] = [parseFloat(drag.li.style.left), parseFloat(drag.li.style.top)];
      save(spots);
      justDragged = true; setTimeout(function(){ justDragged = false; }, 300);
    }
    drag = null;
  }
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", end);

  layout();
  var t = null;
  addEventListener("resize", function(){ clearTimeout(t); t = setTimeout(layout, 150); });
  // lets the Start menu (or a console) put every icon back in the grid
  window.resetIcons = function(){ spots = {}; save(spots); layout(); };
  var tidy = document.getElementById("icontidy");
  if (tidy) tidy.addEventListener("click", function(e){ e.preventDefault(); window.resetIcons(); });
})();
