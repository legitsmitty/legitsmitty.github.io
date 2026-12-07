// Guest Book: flyers pinned to a cork board. Same rules as the pinball high score notes:
// no cussing or slurs, no links, emails, handles, phone numbers, promo spam or keyboard mashing.
// Posts live in Supabase (table "guestbook", written only through the submit_guestbook function).
(function(){
  var SB_URL = "https://xrodirstkmajihdfjmoe.supabase.co", SB_KEY = "sb_publishable_cUPxaE1o3FtM6GBUPaljTg_gffFo1pC";
  var HDR = {"apikey": SB_KEY, "Content-Type": "application/json"};
  var board = document.getElementById("gbboard"), form = document.getElementById("gbform");
  if (!board || !form) return;
  var nameEl = document.getElementById("gbname"), noteEl = document.getElementById("gbnote");
  var err = document.getElementById("gberr"), stat = document.getElementById("gbstat"), send = document.getElementById("gbsend");

  // ---- the same filters the pinball high score board uses ----
  var BAD = ["fuck","fuk","fck","shit","sh1t","bitch","btch","cunt","dick","cock","pussy","asshole","bastard","whore","slut","fag","faggot",
    "nigger","nigga","retard","twat","wank","bollock","prick","piss","douche","jizz","cum","porn","penis","vagina","boob","tits","anal","rape",
    "nazi","hitler","kike","spic","chink","tranny","dyke","motherfucker","goddamn","damn","hell","ass","crap","sex","nude","nudes","onlyfans"];
  var SHORT = {ass:1, cum:1, sex:1, hell:1, damn:1, tits:1, anal:1, piss:1, crap:1, dick:1, cock:1, boob:1, fag:1, spic:1, rape:1, nude:1};
  function squash(t){
    return t.toLowerCase().replace(/[0@]/g,"o").replace(/[1!|]/g,"i").replace(/3/g,"e").replace(/[4]/g,"a").replace(/[5$]/g,"s").replace(/7/g,"t").replace(/(.)\1+/g,"$1");
  }
  function dirty(t){
    var sq = squash(t), joined = sq.replace(/[^a-z]/g,""), words = sq.split(/[^a-z]+/);
    for (var i = 0; i < BAD.length; i++){
      var w = squash(BAD[i]);
      if (SHORT[BAD[i]]){ if (words.indexOf(w) >= 0 || words.indexOf(w + "s") >= 0) return true; }
      else if (joined.indexOf(w) >= 0) return true;
    }
    return false;
  }
  function spammy(t){
    return /(https?:\/\/|www\.|\.(com|net|org|io|co|xyz|ru|ly|gg|me)\b|@[a-z0-9_]{2,}|[a-z0-9._%+-]+@[a-z0-9.-]+)/i.test(t) ||
      /(\d[\s().-]*){7,}/.test(t) || /(.)\1{5,}/.test(t) || /\b(free|promo|discount|crypto|bitcoin|giveaway|followers|subscribe|dm me|click)\b/i.test(t);
  }
  function esc(t){ return String(t).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]; }); }

  // ---- flyers ----
  var PAPER = ["#fdfbf3", "#fff3a8", "#ffd1dc", "#cfe8ff", "#d6f5c9", "#ffe0b3", "#e8dcff"];
  var PINS = ["#e11d48", "#2563eb", "#16a34a", "#f59e0b", "#7c3aed", "#111827"];
  function hash(t){ var h = 2166136261; for (var i = 0; i < t.length; i++){ h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function when(iso){
    var d = new Date(iso); if (isNaN(d)) return "";
    return (d.getMonth() + 1) + "/" + d.getDate() + "/" + String(d.getFullYear()).slice(2);
  }
  function flyer(p){
    var h = hash(String(p.id || "") + p.name + p.note + p.created_at);
    var rot = ((h % 9) - 4) * .9, paper = PAPER[h % PAPER.length], pin = PINS[(h >> 4) % PINS.length];
    var tabs = ""; for (var i = 0; i < 6; i++) tabs += "<i" + (((h >> (8 + i)) & 3) === 0 ? ' class="gone"' : "") + ">SMITTY</i>";
    return '<div class="flyer" style="background:' + paper + ';transform:rotate(' + rot.toFixed(1) + 'deg)">' +
      '<span class="pin" style="background:' + pin + '"></span>' +
      '<h3>' + esc(p.name || "ANON") + '</h3>' +
      '<div class="nt">' + esc(p.note) + '</div>' +
      '<span class="dt">' + when(p.created_at) + '</span>' +
      '<div class="tabs" aria-hidden="true">' + tabs + '</div></div>';
  }
  var posts = [];
  function render(){
    board.innerHTML = posts.length ? posts.map(flyer).join("")
      : '<div class="gb-empty">NO FLYERS YET.<br>BE THE FIRST TO PIN ONE UP.</div>';
  }
  function load(){
    return fetch(SB_URL + "/rest/v1/guestbook?select=id,name,note,created_at&order=created_at.desc&limit=40", {headers: HDR})
      .then(function(r){ if (!r.ok) throw r.status; return r.json(); })
      .then(function(rows){ posts = rows; render(); stat.textContent = rows.length + (rows.length === 1 ? " flyer" : " flyers"); })
      .catch(function(){
        if (!posts.length) board.innerHTML = '<div class="gb-empty">THE BOARD WON\'T LOAD RIGHT NOW.<br>CHECK BACK SOON.</div>';
        stat.textContent = "Offline";
      });
  }
  load(); setInterval(function(){ if (!document.hidden) load(); }, 45000);

  form.addEventListener("submit", function(e){
    e.preventDefault();
    var name = nameEl.value.trim().slice(0, 14) || "ANON", note = noteEl.value.trim().slice(0, 120);
    err.className = "gb-err";
    if (!note){ err.textContent = "WRITE SOMETHING ON YOUR FLYER."; noteEl.focus(); return; }
    if (dirty(name) || dirty(note)){ err.textContent = "KEEP IT CLEAN, Y'ALL. TRY AGAIN."; return; }
    if (spammy(name) || spammy(note)){ err.textContent = "NO LINKS, NUMBERS OR SPAM."; return; }
    send.disabled = true; err.textContent = "PINNING...";
    fetch(SB_URL + "/rest/v1/rpc/submit_guestbook", {method: "POST", headers: HDR, body: JSON.stringify({p_name: name, p_note: note})})
      .then(function(r){ if (!r.ok) return r.json().catch(function(){ return {}; }).then(function(j){ throw j; }); })
      .then(function(){
        noteEl.value = ""; err.className = "gb-err ok"; err.textContent = "PINNED! THANKS FOR STOPPING BY.";
        posts.unshift({name: name, note: note, created_at: new Date().toISOString()}); render(); board.scrollTop = 0;
        setTimeout(load, 800);
      })
      .catch(function(j){
        var m = j && j.message ? String(j.message) : "";
        err.textContent = /slow down/i.test(m) ? "SLOW DOWN THERE. TRY AGAIN IN A MINUTE." : /clean|spam|link/i.test(m) ? m.toUpperCase() + "." : /already/i.test(m) ? "THAT FLYER'S ALREADY UP." : "COULDN'T PIN IT. TRY AGAIN LATER.";
      })
      .then(function(){ send.disabled = false; });
  });
})();
