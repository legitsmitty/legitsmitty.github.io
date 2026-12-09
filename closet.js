// Legit Smitty character closet: the item catalog (with each item's token price; 0 = free)
// and a layered pixel renderer. Shared by the My Character window and the corner buddy. Item ids and
// prices must match closet_items() in Supabase (the server checks ownership when an outfit is saved).
(function(){
  var K = "#1a1420";                                // outline
  var SLOTS = ["skin", "hairColor", "hair", "hat", "top", "bottom", "shoes", "face", "held", "habit"];
  var LABELS = {skin:"Skin", hairColor:"Hair Color", hair:"Hair", hat:"Hats", top:"Tops", bottom:"Bottoms", shoes:"Shoes", face:"Face", held:"In Hand", habit:"Habit"};

  // [id, name, price in tokens]
  var CATALOG = {
    skin:      [["s1","Light",0],["s2","Fair",0],["s3","Tan",0],["s4","Brown",0],["s5","Deep",0]],
    hairColor: [["brown","Brown",0],["black","Black",0],["blonde","Blonde",0],["ginger","Ginger",0],["gray","Gray",0]],
    hair:      [["shaggy","Shaggy",0],["buzz","Buzz",0],["bald","Bald",0],["long","Long",0],["mullet","Mullet",1],["wild","Screamin' Hair",4]],
    hat:       [["none","No Hat",0],["beanie","Beanie",0],["trucker","Red Smitty Hat",0],["cowboy","Cowboy Hat",2],["legithat","Green LEGIT Hat",2],["bucket","Bucket Hat",2],["partyhat","Party Hat",5],["crown","Crown",8]],
    top:       [["tee","White Tee",0],["hoodie","Hoodie",0],["flannel","Flannel",1],["pearlsnap","Pearl Snap",2],["lovels","I \u2665 LS Tee",2],["albumtee","Album Tee",3],["denim","Denim Jacket",3],["bowling","Bowling Shirt",4],["redshirt","Screamin' Red Shirt",4],["rhinestone","Rhinestone Jacket",5]],
    bottom:    [["jeans","Jeans",0],["shorts","Shorts",0],["blackjeans","Black Jeans",1],["camo","Camo Pants",3],["overalls","Overalls",3],["rhinepants","Rhinestone Pants",5]],
    shoes:     [["sneakers","Sneakers",0],["flipflops","Flip Flops",1],["boots","Cowboy Boots",2],["muddy","Muddy Boots",4]],
    face:      [["none","Nothing",0],["glasses","Glasses",0],["shades","Sunglasses",1],["stache","Mustache",2],["bandana","Bandana",2],["beard","Big Beard",3]],
    held:      [["none","Nothing",0],["mic","Microphone",0],["coffee","Coffee",1],["guitar","Guitar",3],["banjo","Banjo",4],["jug","Moonshine Jug",4],["cig","Lit Cigarette",5],["tnt","Dynamite",5]],
    // what your corner buddy does when he's killing time
    habit:     [["mix","A Little of Everything",0],["smoke","Smoking",0],["gum","Bubble Gum",0],["sleepy","Sleepy",0]]
  };
  var DEFAULT = {skin:"s2", hairColor:"brown", hair:"shaggy", hat:"trucker", top:"tee", bottom:"jeans", shoes:"sneakers", face:"none", held:"none", habit:"mix"};

  var SKIN = {s1:["#ffe0c4","#e9bd99"], s2:["#f2c29b","#d79a72"], s3:["#d9a06e","#b97f4f"], s4:["#a8693f","#86502c"], s5:["#6b4026","#52301c"]};
  var HAIR = {brown:["#6b4423","#4a2d16"], black:["#2b2530","#16121a"], blonde:["#e8c15a","#b8922f"], ginger:["#c8642a","#9a4719"], gray:["#b5b0ba","#86818c"]};

  function priceOf(slot, id){ var l = CATALOG[slot] || []; for (var i = 0; i < l.length; i++) if (l[i][0] === id) return l[i][2]; return null; }
  function clean(o){ var r = {}; SLOTS.forEach(function(s){ r[s] = (o && priceOf(s, o[s]) !== null) ? o[s] : DEFAULT[s]; }); return r; }

  // ---- pixel grid renderer: 32 x 48 art pixels, then an outline pass ----
  var W = 32, H = 48;
  function render(canvas, outfit, scale){
    var o = clean(outfit), g = [], i;
    for (i = 0; i < W * H; i++) g.push(null);
    function R(x, y, w, h, c){ for (var yy = y; yy < y + h; yy++) for (var xx = x; xx < x + w; xx++) if (xx >= 0 && xx < W && yy >= 0 && yy < H) g[yy * W + xx] = c; }
    function P(x, y, c){ R(x, y, 1, 1, c); }
    var sk = SKIN[o.skin], hc = HAIR[o.hairColor];

    // body
    R(11, 6, 10, 10, sk[0]); R(11, 15, 10, 1, sk[1]);        // head
    R(10, 10, 1, 3, sk[1]); R(21, 10, 1, 3, sk[1]);           // ears
    R(14, 16, 4, 2, sk[1]);                                   // neck
    R(10, 18, 12, 12, sk[0]);                                 // torso (covered by tops)
    R(7, 18, 3, 12, sk[0]); R(22, 18, 3, 12, sk[0]);          // arms
    R(7, 30, 3, 2, sk[0]); R(22, 30, 3, 2, sk[0]);            // hands
    R(11, 30, 5, 12, sk[0]); R(16, 30, 5, 12, sk[0]);         // legs
    // face
    R(13, 10, 1, 2, K); R(18, 10, 1, 2, K); R(15, 13, 2, 1, "#9a4a4a");

    // bottoms
    var b = o.bottom;
    if (b === "jeans" || b === "blackjeans" || b === "overalls" || b === "rhinepants" || b === "camo"){
      var c1 = {jeans:"#3b6fb6", blackjeans:"#2c2a33", overalls:"#3b6fb6", rhinepants:"#f4efe2", camo:"#5f6b3a"}[b], c2 = {jeans:"#2c5492", blackjeans:"#1c1a22", overalls:"#2c5492", rhinepants:"#d8cfb8", camo:"#3f4a26"}[b];
      R(11, 29, 10, 13, c1); R(15, 32, 2, 10, c2); P(15, 29, c2); P(16, 29, c2);
      if (b === "rhinepants"){ for (i = 31; i < 42; i += 2){ P(11, i, "#ffd23f"); P(20, i, "#ff5a8a"); } }
      if (b === "camo"){ [[12,31],[18,33],[13,36],[19,38],[12,40],[17,30],[14,34],[20,41]].forEach(function(q){ R(q[0], q[1], 2, 2, q[0] % 2 ? "#8a7a4a" : "#2f3a1c"); }); }
    } else if (b === "shorts"){ R(11, 29, 10, 6, "#c8a36a"); R(15, 32, 2, 3, "#a8844f"); }

    // tops
    var t = o.top, full = {hoodie:1, flannel:1, pearlsnap:1, rhinestone:1, denim:1};
    var TC = {tee:["#f4efe2","#d8d2c2"], hoodie:["#6b7a8f","#55637a"], flannel:["#c8102e","#7a0a1c"], pearlsnap:["#9ac4e8","#6f9fcb"], albumtee:["#2b2530","#1a1420"], lovels:["#f4efe2","#d8d2c2"], redshirt:["#d62839","#a3122a"], rhinestone:["#f4efe2","#d8cfb8"], denim:["#5b86c4","#3f679f"], bowling:["#2fa8a0","#f4efe2"]}[t];
    R(10, 18, 12, 12, TC[0]);
    if (full[t]){ R(7, 18, 3, 12, TC[0]); R(22, 18, 3, 12, TC[0]); } else { R(7, 18, 3, 4, TC[0]); R(22, 18, 3, 4, TC[0]); }
    R(13, 18, 6, 1, TC[1]);                                   // collar line
    if (t === "flannel"){ for (i = 18; i < 30; i += 3){ R(7, i, 18, 1, "#7a0a1c"); } for (i = 8; i < 25; i += 3){ R(i, 18, 1, 12, "#7a0a1c"); } R(10, 18, 12, 1, "#e8a33a"); }
    if (t === "hoodie"){ R(11, 16, 10, 2, TC[1]); R(12, 25, 8, 3, TC[1]); P(14, 19, "#f4efe2"); P(17, 19, "#f4efe2"); P(14, 20, "#f4efe2"); P(17, 20, "#f4efe2"); }
    if (t === "pearlsnap"){ R(10, 18, 12, 3, TC[1]); for (i = 21; i < 30; i += 2) P(15, i, "#ffffff"); P(12, 22, "#ffffff"); P(19, 22, "#ffffff"); }
    if (t === "albumtee"){ R(12, 21, 8, 5, "#7cc4e8"); R(12, 24, 8, 2, "#4f8a3a"); R(14, 22, 3, 2, "#8a3a2a"); P(15, 21, "#c9ced6"); }
    if (t === "denim"){ R(12, 18, 2, 12, TC[1]); R(18, 18, 2, 12, TC[1]); R(14, 18, 4, 12, "#f4efe2"); P(11, 21, "#c9ced6"); P(20, 21, "#c9ced6"); R(7, 28, 3, 1, TC[1]); R(22, 28, 3, 1, TC[1]); }
    if (t === "bowling"){ R(13, 18, 3, 12, "#f4efe2"); R(7, 18, 3, 4, "#f4efe2"); P(18, 21, "#ffd23f"); P(19, 22, "#ffd23f"); P(18, 23, "#ffd23f"); P(15, 20, K); P(15, 23, K); P(15, 26, K); }
    if (t === "redshirt"){ P(13, 18, "#ffffff"); P(18, 18, "#ffffff"); P(14, 19, "#ffffff"); P(17, 19, "#ffffff"); }
    if (t === "lovels"){   // I <3 LS, stacked like the classic tourist tee
      var RD = "#c8102e";
      R(12, 20, 1, 4, K);                                                        // I
      P(15, 20, RD); P(17, 20, RD); R(14, 21, 5, 1, RD); R(15, 22, 3, 1, RD); P(16, 23, RD);   // heart
      R(13, 25, 1, 5, K); R(13, 29, 3, 1, K);                                    // L
      R(17, 25, 3, 1, K); P(17, 26, K); R(17, 27, 3, 1, K); P(19, 28, K); R(17, 29, 3, 1, K);  // S
    }
    if (t === "rhinestone"){ for (i = 19; i < 30; i += 2){ P(11, i, "#ffd23f"); P(20, i, "#ffd23f"); P(8, i, "#ff5a8a"); P(23, i, "#5ad1ff"); } R(15, 18, 2, 12, "#d8cfb8"); P(13, 22, "#e11d48"); P(18, 22, "#e11d48"); }

    // overalls bib goes over the top
    if (b === "overalls"){ R(12, 22, 8, 8, "#3b6fb6"); R(11, 18, 2, 5, "#2c5492"); R(19, 18, 2, 5, "#2c5492"); P(13, 22, "#ffd23f"); P(18, 22, "#ffd23f"); R(14, 24, 4, 2, "#2c5492"); }

    // shoes
    var s = o.shoes;
    if (s === "flipflops"){ R(10, 43, 6, 2, "#ff5a8a"); R(16, 43, 6, 2, "#ff5a8a"); P(13, 42, "#5ad1ff"); P(18, 42, "#5ad1ff"); }
    else if (s === "sneakers"){ R(10, 42, 6, 3, "#ffffff"); R(16, 42, 6, 3, "#ffffff"); R(10, 44, 6, 1, "#c8102e"); R(16, 44, 6, 1, "#c8102e"); }
    else { var bc = s === "muddy" ? ["#5c3b22","#3d2614"] : ["#8a5a2b","#6b4220"];
      R(10, 37, 6, 8, bc[0]); R(16, 37, 6, 8, bc[0]); R(10, 37, 6, 1, bc[1]); R(16, 37, 6, 1, bc[1]); R(9, 44, 7, 1, bc[1]); R(16, 44, 7, 1, bc[1]);
      if (s === "muddy"){ P(11, 40, "#7a5530"); P(13, 42, "#7a5530"); P(18, 39, "#7a5530"); P(20, 42, "#7a5530"); P(12, 43, "#a07a4a"); P(19, 43, "#a07a4a"); }
      else { P(12, 40, "#d9a25a"); P(19, 40, "#d9a25a"); } }

    // face accessories (bandana is around the neck)
    var f = o.face;
    if (f === "glasses"){ R(12, 9, 3, 3, K); R(17, 9, 3, 3, K); P(13, 10, "#cfe8ff"); P(18, 10, "#cfe8ff"); R(15, 9, 2, 1, K); }
    if (f === "shades"){ R(12, 9, 3, 3, K); R(17, 9, 3, 3, K); R(15, 9, 2, 1, K); P(12, 9, "#5a5070"); P(17, 9, "#5a5070"); }
    if (f === "stache"){ R(13, 12, 6, 1, hc[1]); P(12, 13, hc[1]); P(19, 13, hc[1]); }
    if (f === "beard"){ R(11, 12, 10, 4, hc[0]); R(12, 16, 8, 2, hc[0]); R(13, 18, 6, 1, hc[0]); R(15, 13, 2, 1, "#9a4a4a"); R(11, 12, 10, 1, hc[1]); }
    if (f === "bandana"){ R(12, 16, 8, 2, "#c8102e"); R(14, 18, 4, 1, "#c8102e"); P(15, 19, "#c8102e"); P(13, 16, "#ffffff"); P(17, 17, "#ffffff"); }

    // hair
    var h = o.hair;
    if (h === "shaggy"){ R(10, 4, 12, 4, hc[0]); R(10, 8, 1, 3, hc[0]); R(21, 8, 1, 3, hc[0]); P(12, 8, hc[0]); P(15, 8, hc[0]); P(18, 8, hc[0]); R(11, 4, 10, 1, hc[1]); }
    if (h === "buzz"){ R(11, 5, 10, 2, hc[0]); P(12, 5, hc[1]); P(16, 5, hc[1]); P(19, 5, hc[1]); }
    if (h === "long"){ R(10, 4, 12, 3, hc[0]); R(9, 6, 2, 16, hc[0]); R(21, 6, 2, 16, hc[0]); R(11, 7, 2, 1, hc[0]); R(19, 7, 2, 1, hc[0]); }
    if (h === "mullet"){ R(11, 4, 10, 3, hc[0]); R(10, 6, 1, 4, hc[0]); R(21, 6, 1, 4, hc[0]); R(9, 10, 2, 9, hc[0]); R(21, 10, 2, 9, hc[0]); R(11, 4, 10, 1, hc[1]); }
    if (h === "wild"){ R(10, 4, 12, 3, hc[0]); [10, 13, 16, 19, 21].forEach(function(x){ R(x, 1, 1, 3, hc[0]); }); R(8, 5, 2, 1, hc[0]); R(22, 5, 2, 1, hc[0]); R(7, 8, 3, 1, hc[0]); R(22, 8, 3, 1, hc[0]); R(8, 11, 2, 1, hc[0]); R(22, 11, 2, 1, hc[0]); }

    // hats
    var hat = o.hat;
    if (hat === "beanie"){ R(10, 2, 12, 6, "#2563eb"); R(10, 6, 12, 2, "#1e40af"); P(15, 1, "#ffd23f"); P(16, 1, "#ffd23f"); }
    if (hat === "trucker"){ R(11, 2, 10, 5, "#c8102e"); R(12, 3, 8, 3, "#f4efe2"); R(9, 7, 14, 1, "#7a0a1c"); }
    if (hat === "legithat"){ R(11, 2, 10, 5, "#2e9e4f"); R(12, 3, 8, 3, "#f4efe2"); R(9, 7, 14, 1, "#1f6b33"); }
    if (hat === "cowboy"){ R(12, 0, 8, 6, "#8a5a2b"); R(14, 0, 4, 1, "#6b4220"); R(12, 5, 8, 1, "#3d2614"); R(5, 6, 22, 2, "#8a5a2b"); P(5, 5, "#8a5a2b"); P(26, 5, "#8a5a2b"); R(6, 7, 20, 1, "#6b4220"); }
    if (hat === "bucket"){ R(11, 2, 10, 5, "#c8a36a"); R(9, 6, 14, 2, "#a8844f"); R(11, 5, 10, 1, "#8a6a3a"); }
    if (hat === "crown"){ R(11, 3, 10, 4, "#ffd23f"); P(11, 2, "#ffd23f"); P(15, 1, "#ffd23f"); P(16, 1, "#ffd23f"); P(20, 2, "#ffd23f"); R(13, 2, 1, 1, "#ffd23f"); R(18, 2, 1, 1, "#ffd23f"); P(13, 4, "#e4384b"); P(16, 4, "#5ad1ff"); P(18, 4, "#2fbf4f"); R(11, 6, 10, 1, "#c8962a"); }
    if (hat === "partyhat"){ R(15, 0, 2, 1, "#ffd23f"); R(14, 1, 4, 2, "#ff5a8a"); R(13, 3, 6, 2, "#5ad1ff"); R(12, 5, 8, 2, "#ff5a8a"); P(15, 3, "#ffd23f"); P(14, 5, "#ffd23f"); P(17, 5, "#ffd23f"); }

    // held items (viewer's right hand) and the cigarette in his mouth
    var hd = o.held;
    if (hd === "mic"){ R(25, 25, 2, 7, "#3a3340"); R(24, 22, 4, 4, "#c9ced6"); P(25, 23, "#ffffff"); }
    if (hd === "guitar"){ R(24, 26, 7, 9, "#d9a25a"); R(25, 24, 5, 2, "#d9a25a"); R(26, 29, 3, 3, "#3d2614"); R(27, 12, 2, 12, "#6b4220"); R(26, 10, 4, 3, "#3d2614"); R(24, 33, 7, 1, "#b07a42"); }
    if (hd === "coffee"){ R(24, 27, 4, 5, "#f4efe2"); R(24, 28, 4, 2, "#8a5a2b"); R(28, 28, 1, 2, "#f4efe2"); P(25, 25, "#c9ced6"); P(26, 23, "#c9ced6"); }
    if (hd === "banjo"){ R(23, 27, 8, 8, "#e8e4dc"); R(24, 28, 6, 6, "#f4efe2"); R(23, 27, 8, 1, "#8a5a2b"); R(23, 34, 8, 1, "#8a5a2b"); R(26, 30, 2, 2, "#8a5a2b"); R(27, 12, 2, 15, "#6b4220"); R(26, 10, 4, 3, "#3d2614"); }
    if (hd === "jug"){ R(24, 27, 6, 7, "#8a5a2b"); R(25, 25, 4, 2, "#8a5a2b"); R(26, 24, 2, 1, "#f4efe2"); R(24, 29, 6, 2, "#f4efe2"); P(25, 29, K); P(27, 29, K); P(29, 29, K); P(26, 30, K); P(28, 30, K); }
    if (hd === "tnt"){ R(25, 22, 3, 11, "#c8102e"); R(25, 24, 3, 1, "#f4efe2"); R(25, 30, 3, 1, "#f4efe2"); R(26, 19, 1, 3, "#5a4636"); P(27, 18, "#ffd23f"); P(26, 17, "#ff8a1f"); P(28, 17, "#fff7c2"); }
    if (hd === "cig"){ R(17, 13, 4, 1, "#f4efe2"); P(21, 13, "#ff5a1f"); P(22, 11, "#c9ced6"); P(23, 9, "#c9ced6"); P(22, 7, "#c9ced6"); }

    // outline pass
    var out = g.slice();
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++){
      if (g[y * W + x]) continue;
      if ((x > 0 && g[y * W + x - 1]) || (x < W - 1 && g[y * W + x + 1]) || (y > 0 && g[(y - 1) * W + x]) || (y < H - 1 && g[(y + 1) * W + x])) out[y * W + x] = K;
    }
    scale = scale || 5;
    canvas.width = W * scale; canvas.height = H * scale;
    var ctx = canvas.getContext("2d"); ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (i = 0; i < W * H; i++) if (out[i]){ ctx.fillStyle = out[i]; ctx.fillRect((i % W) * scale, Math.floor(i / W) * scale, scale, scale); }
    if (hat === "trucker") hatText(ctx, "SMITTY", 12 * scale, 3 * scale, 8 * scale, 3 * scale, "#c8102e");
    if (hat === "legithat") hatText(ctx, "LEGIT", 12 * scale, 3 * scale, 8 * scale, 3 * scale, "#1f8a3e");
  }

  // tiny 3x5 letters for writing on clothes
  var GLYPH = {S:["111","100","111","001","111"], M:["101","111","111","101","101"], I:["111","010","010","010","111"],
               T:["111","010","010","010","010"], Y:["101","101","010","010","010"],
               L:["100","100","100","100","111"], E:["111","100","110","100","111"], G:["111","100","101","101","111"]};
  function hatText(ctx, word, x, y, w, h, col){
    var cols = word.length * 4 - 1, p = Math.max(1, Math.floor(Math.min(w / cols, h / 5)));
    if (cols * p > w + 2) return;                     // too small to read (desktop icon): leave the panel plain
    var x0 = Math.round(x + (w - cols * p) / 2), y0 = Math.round(y + (h - 5 * p) / 2);
    ctx.fillStyle = col;
    for (var c = 0; c < word.length; c++){ var g = GLYPH[word[c]];
      for (var r = 0; r < 5; r++) for (var k = 0; k < 3; k++) if (g[r][k] === "1") ctx.fillRect(x0 + (c * 4 + k) * p, y0 + r * p, p, p); }
  }

  window.SmittyCloset = {CATALOG: CATALOG, SLOTS: SLOTS, LABELS: LABELS, DEFAULT: DEFAULT, priceOf: priceOf, clean: clean, render: render, SKIN: SKIN, HAIR: HAIR};
})();
