// My Character: username + password accounts (Supabase functions in supabase/accounts.sql),
// a pixel character to dress up, and clothes that unlock with your best pinball score.
(function(){
  var C = window.SmittyCloset; if (!C) return;
  var SB_URL = "https://xrodirstkmajihdfjmoe.supabase.co", SB_KEY = "sb_publishable_cUPxaE1o3FtM6GBUPaljTg_gffFo1pC";
  var TOKEN = "smittyToken";
  var $ = function(id){ return document.getElementById(id); };
  var loginForm = $("chlogin"), main = $("chmain"), err = $("cherr"), msg = $("chmsg"), stat = $("chstat");
  var canvas = $("chcanvas"), icon = $("chicon"), tabs = $("chtabs"), items = $("chitems");
  if (!loginForm) return;

  function token(){ try { return localStorage.getItem(TOKEN); } catch(e){ return null; } }
  function setToken(t){ try { if (t) localStorage.setItem(TOKEN, t); else localStorage.removeItem(TOKEN); } catch(e){} }
  function rpc(fn, args){
    return fetch(SB_URL + "/rest/v1/rpc/" + fn, {method: "POST", headers: {"apikey": SB_KEY, "Content-Type": "application/json"}, body: JSON.stringify(args)})
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error((j && j.message) || "Something went wrong"); return j; }); });
  }
  function k(n){ return n >= 1000 ? (n % 1000 ? (n / 1000).toFixed(1) : n / 1000) + "K" : String(n); }

  var acct = null, outfit = C.clean({}), saved = null, slot = "hat";

  // desktop icon: a head-and-shoulders portrait of your character (art rows 0-28, columns 4-27),
  // drawn at exactly 2 screen pixels per art pixel and shown at that same size, so both eyes come out even
  var full = document.createElement("canvas");
  function drawIcon(){
    C.render(full, acct ? outfit : C.DEFAULT, 2);
    icon.width = 48; icon.height = 58;
    var x = icon.getContext("2d"); x.imageSmoothingEnabled = false; x.clearRect(0, 0, 48, 58);
    x.drawImage(full, 8, 0, 48, 58, 0, 0, 48, 58);
  }
  // token count changed but the saved outfit didn't
  function emitTokens(){ $("chtok").textContent = (acct.tokens || 0).toLocaleString("en-US") + " TOKENS"; emit(); }
  // tell the little corner buddy (buddy.js) what you're wearing
  function emit(){ try { window.dispatchEvent(new CustomEvent("smitty-outfit", {detail: {outfit: acct ? saved : null, name: acct ? acct.username : null, tokens: acct ? acct.tokens || 0 : 0}})); } catch(e){} }
  function show(){
    var on = !!acct;
    loginForm.hidden = on; main.hidden = !on;
    stat.textContent = on ? "Logged in as " + acct.username : "Not logged in";
    if (on){
      $("chname").textContent = acct.username.toUpperCase();
      $("chbest").textContent = "BEST: " + acct.best_score.toLocaleString("en-US");
      $("chtok").textContent = (acct.tokens || 0).toLocaleString("en-US") + " TOKENS";
      C.render(canvas, outfit, 4); renderTabs(); renderItems();
      $("chaddmail").hidden = acct.has_email !== false;
    }
    drawIcon(); emit();
  }
  function renderTabs(){
    tabs.innerHTML = C.SLOTS.map(function(s){ return '<button type="button" class="ch-tab" data-s="' + s + '" aria-pressed="' + (s === slot) + '">' + C.LABELS[s].toUpperCase() + '</button>'; }).join("");
  }
  // free items, plus items you bought with tokens or won from the slot machine
  function owned(sl, id){ return !!(acct && (acct.bonus || []).some(function(b){ return b.slot === sl && b.id === id; })); }
  function isLocked(sl, id){ return C.priceOf(sl, id) > 0 && !owned(sl, id); }
  var pending = null;                                   // click a locked item twice to buy it
  function renderItems(){
    items.innerHTML = C.CATALOG[slot].map(function(it){
      var locked = isLocked(slot, it[0]), on = outfit[slot] === it[0], prize = false;
      return '<button type="button" class="ch-item' + (locked ? " locked" : "") + '" data-id="' + it[0] + '" aria-pressed="' + on + '"' + (locked ? ' title="Costs ' + it[2] + ' token' + (it[2] === 1 ? '' : 's') + '. Click twice to buy."' : "") + '>' +
        it[1].toUpperCase() + (locked ? '<span class="lk">BUY: ' + it[2] + (it[2] === 1 ? ' TOKEN' : ' TOKENS') + '</span>' : it[2] > 0 ? '<span class="lk" style="color:#7cf27c">OWNED</span>' : "") + '</button>';
    }).join("");
  }
  function dirty(){ return JSON.stringify(outfit) !== JSON.stringify(saved); }
  function setMsg(t, ok){ msg.textContent = t; msg.className = "ch-err" + (ok ? " ok" : ""); }

  tabs.addEventListener("click", function(e){ var b = e.target.closest(".ch-tab"); if (!b) return; slot = b.dataset.s; renderTabs(); renderItems(); });
  items.addEventListener("click", function(e){
    var b = e.target.closest(".ch-item"); if (!b) return;
    var id = b.dataset.id, cost = C.priceOf(slot, id);
    if (isLocked(slot, id)){
      var have = acct.tokens || 0;
      if (have < cost){ pending = null; setMsg("THAT'S " + cost + " TOKENS. YOU'VE GOT " + have + ". GRAB MORE IN PINBALL OR THE TIP JAR."); return; }
      if (!pending || pending.slot !== slot || pending.id !== id){ pending = {slot: slot, id: id}; setMsg("CLICK AGAIN TO BUY FOR " + cost + (cost === 1 ? " TOKEN." : " TOKENS."), true); return; }
      pending = null; setMsg("BUYING...");
      var sl = slot;
      rpc("account_buy_item", {p_token: token(), p_slot: sl, p_id: id}).then(function(a){
        acct = a; outfit[sl] = id; C.render(canvas, outfit, 4); renderItems(); emitTokens();
        setMsg("BOUGHT IT! HIT SAVE TO WEAR IT.", true);
      }).catch(function(e){ setMsg(String(e.message).toUpperCase() + "."); });
      return;
    }
    pending = null;
    outfit[slot] = b.dataset.id; C.render(canvas, outfit, 4); renderItems();
    setMsg(dirty() ? "DON'T FORGET TO SAVE." : "", false);
  });
  $("chsave").addEventListener("click", function(){
    var t = token(); if (!t) return;
    this.disabled = true; setMsg("SAVING...");
    var btn = this;
    rpc("account_save_outfit", {p_token: t, p_outfit: outfit}).then(function(a){
      acct = a; outfit = C.clean(a.outfit); saved = Object.assign({}, outfit); setMsg("LOOKIN' GOOD. SAVED!", true); drawIcon(); emit();
    }).catch(function(e){ setMsg(String(e.message).toUpperCase() + "."); }).then(function(){ btn.disabled = false; });
  });
  $("chout").addEventListener("click", function(){
    var t = token(); setToken(null); acct = null; err.textContent = ""; setMsg(""); try { localStorage.removeItem("smittyUser"); } catch(e){} setMode("in");
    if (t) rpc("account_logout", {p_token: t}).catch(function(){});
    show(); notifyGame();
  });

  // log in / sign up: two modes. Sign up asks for username, email and password; log in takes username or email.
  var EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i, emailEl = $("chemail"), mode = "up";
  function setMode(m){
    mode = m; var up = m === "up";
    $("chmodeup").setAttribute("aria-pressed", up); $("chmodein").setAttribute("aria-pressed", !up);
    emailEl.hidden = !up; emailEl.required = up;
    $("chuser").placeholder = up ? "username" : "username or email"; $("chuser").setAttribute("aria-label", up ? "Username" : "Username or email");
    $("chpass").setAttribute("autocomplete", up ? "new-password" : "current-password");
    $("chgo").textContent = up ? "SIGN UP" : "LOG IN";
    $("chhead").textContent = up ? "MAKE YOUR CHARACTER" : "WELCOME BACK";
    $("chnote").innerHTML = up ? "AN EMAIL IS REQUIRED TO SIGN UP.<br>DON'T FORGET YOUR PASSWORD." : "LOG IN WITH YOUR USERNAME OR EMAIL.";
    err.textContent = "";
  }
  $("chmodeup").addEventListener("click", function(){ setMode("up"); $("chuser").focus(); });
  $("chmodein").addEventListener("click", function(){ setMode("in"); $("chuser").focus(); });
  // been here before on this browser? start on log in
  var seen = null; try { seen = localStorage.getItem("smittyUser") || localStorage.getItem("smittySeen"); } catch(e){}
  setMode(seen ? "in" : "up");

  function enter(){
    var fn = mode === "up" ? "account_signup" : "account_login";
    var u = $("chuser").value.trim(), p = $("chpass").value, args = {p_username: u, p_password: p};
    err.className = "ch-err";
    if (fn === "account_signup"){
      if (!/^[A-Za-z0-9_]{3,14}$/.test(u)){ err.textContent = "NAME: 3-14 LETTERS, NUMBERS OR _"; $("chuser").focus(); return; }
      if (!EMAIL.test(emailEl.value.trim())){ err.textContent = "ENTER A REAL EMAIL."; emailEl.focus(); return; }
      args.p_email = emailEl.value.trim();
    } else if (!u){ err.textContent = "ENTER YOUR USERNAME OR EMAIL."; $("chuser").focus(); return; }
    if (p.length < 6){ err.textContent = "PASSWORD: AT LEAST 6 CHARACTERS"; $("chpass").focus(); return; }
    $("chgo").disabled = true; err.textContent = fn === "account_signup" ? "MAKING YOUR CHARACTER..." : "LOGGING IN...";
    rpc(fn, args).then(function(j){
      if (j.error) throw new Error(j.error);
      setToken(j.token); load(j.account); $("chpass").value = ""; err.textContent = "";
      try { localStorage.setItem("smittySeen", "1"); } catch(e){}
      setMsg(fn === "account_signup" ? "WELCOME! PICK YOUR FIT, THEN SAVE." : "WELCOME BACK.", true);
      notifyGame();
    }).catch(function(e){ err.textContent = String(e.message).toUpperCase() + "."; })
      .then(function(){ $("chgo").disabled = false; });
  }
  // accounts made before email was required add one here
  $("chaddmail").addEventListener("submit", function(e){
    e.preventDefault();
    var m = $("chnewmail").value.trim();
    if (!EMAIL.test(m)){ setMsg("ENTER A REAL EMAIL."); return; }
    rpc("account_set_email", {p_token: token(), p_email: m}).then(function(a){ acct.has_email = a.has_email; $("chaddmail").hidden = true; setMsg("EMAIL ADDED. NOW SAVE YOUR FIT.", true); })
      .catch(function(e){ setMsg(String(e.message).toUpperCase() + "."); });
  });
  loginForm.addEventListener("submit", function(e){ e.preventDefault(); enter(); });

  function load(a){ acct = a; outfit = C.clean(a.outfit); saved = Object.assign({}, outfit); try { localStorage.setItem("smittyUser", a.username); } catch(e){} show(); }
  function refresh(){
    var t = token(); if (!t){ show(); return; }
    rpc("account_me", {p_token: t}).then(function(a){
      var keep = acct && dirty() ? outfit : null;          // don't throw away unsaved changes
      load(a); if (keep){ outfit = keep; C.render(canvas, outfit, 4); renderItems(); }
    }).catch(function(e){ if (/not logged in/i.test(e.message)){ setToken(null); acct = null; } show(); });
  }
  // let the pinball game know who's playing (it records scores to the account)
  function notifyGame(){ try { var f = $("pbframe"); if (f && f.contentWindow) f.contentWindow.postMessage("smitty-account", location.origin); } catch(e){} }
  // pinball tells us when a game unlocked something
  window.addEventListener("message", function(e){
    if (e.origin !== location.origin || !e.data || e.data.type !== "smitty-unlocked") return;
    refresh();
    var n = (e.data.items || []).length;
    if (n) setMsg(n + " NEW ITEM" + (n > 1 ? "S" : "") + " UNLOCKED!", true);
  });
  refresh();
  setInterval(function(){ if (!document.hidden && acct) refresh(); }, 60000);
})();
