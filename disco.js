// Discography: every Legit Smitty release on a record shelf that sweeps in across the screen.
// Covers come from Spotify (or Bandcamp for releases that aren't on Spotify); clicking a record opens it there.
(function(){
  var shelf = document.getElementById("dcshelf"), tabs = document.getElementById("dctabs"), count = document.getElementById("dccount");
  if (!shelf) return;
  var BC = "https://legitsmitty.bandcamp.com";
  function art(id){ return "https://f4.bcbits.com/img/" + id + "_2.jpg"; }   // 350px covers
  // Releases on Spotify use Spotify's current cover art, info and link; the rest come from Bandcamp.
  var SP = "https://open.spotify.com/album/";
  function sp(id){ return "https://i.scdn.co/image/" + id; }                  // 300px covers
  // [title, link, cover, year, songs, kind]   newest first; no two releases with the same cover art
  // (Losin' You' is left off: same art as What's The Difference?)
  var RELEASES = [
    ["This Living Ain't That Hard", SP + "770hR1UIfWdHnpDv4RYiR9", sp("ab67616d0000e1a3e77bb267d4a5804674a3c8d9"), "2026", 9, "album"],
    ["What's The Difference?", SP + "6T4nzLElanUFiFtL2dwcUn", sp("ab67616d0000e1a34e1784aa45485e4ca6855ae5"), "2026", 2, "single"],
    ["Hellbent", SP + "3BCVlsuOzzOmbrqmdlV7iM", sp("ab67616d0000e1a32cf1b40d176b3a8ca9c6081b"), "2025", 6, "ep"],
    ["Good Grief", SP + "4dsJQOWhVU83MtAJyBDcMg", sp("ab67616d0000e1a333daa9974b35a556e670d2db"), "2024", 8, "album"],
    ["Yours Truly", SP + "1DtN9t26jGlRuHmh5dF2Q1", sp("ab67616d0000e1a3827aa4f13cbc13b8a5b8503c"), "2024", 4, "ep"],
    ["Medicine Songs", SP + "2PoeQjAE8XISqUCasj2lro", sp("ab67616d0000e1a352a861e0ff077e9694698508"), "2023", 10, "album"],
    ["Short Talks", SP + "7nZLGTDI6Q4jV45C7o1GIT", sp("ab67616d0000e1a321d83d542030f1c5817764b7"), "2022", 2, "single"],
    ["Two Cents / Buffalo", SP + "51cWFPvAd0yO15qvnsCcpy", sp("ab67616d0000e1a37fb0d05c4f008b3a915062f6"), "2022", 2, "single"],
    ["New House, Same Neighborhood", SP + "6X3jv3q79eNDlGey6imeDO", sp("ab67616d0000e1a322593d263e9f49dfddd5a9a2"), "2022", 6, "ep"],
    ["Can Your Love Cover Me?", BC + "/track/can-your-love-cover-me", art("a3234447710"), "2022", 1, "single"],
    ["Pleased as Punch", SP + "6NNlmf8bTtenFwYeQkJwot", sp("ab67616d0000e1a396d6b8653f31acf4128c099a"), "2021", 1, "single"],
    ["Holy Sounds", SP + "6cgzVkvPYk8iq63EgbB1kn", sp("ab67616d0000e1a33596e13ac73217066c6616d1"), "2021", 2, "single"],
    ["Goodwill Steeple", SP + "0NQKDAuObgzIqRXXYU50M4", sp("ab67616d0000e1a3295e1f6735495e4d068187f9"), "2021", 5, "ep"],
    ["Fallin' (in and out of love with you)", SP + "4rV7y0J45DWgDDkjOLr2WD", sp("ab67616d0000e1a3a497f8162bd6785dbbfddc78"), "2020", 1, "single"],
    ["Wasteland Tapes", SP + "3B9Qqs7lDK4O75vZYp9ndy", sp("ab67616d0000e1a3601148e2db678c50c263dd18"), "2020", 6, "ep"],
    ["Coffee", SP + "7hUxEyDqjPuylTJFYzJ3yc", sp("ab67616d0000e1a3e47bea3d3dc5241985bd7c50"), "2020", 1, "single"],
    ["Headstart (Live)", BC + "/track/headstart-live", art("a0872336023"), "2020", 1, "single"],
    ["Summer Sampler", SP + "4itiDgt57LEUBnyxMOmjp1", sp("ab67616d0000e1a3c62b4a15d83962ec32cec933"), "2019", 7, "album"],
    ["Head Start b/W Head Start", SP + "3jslSnxgMKxmNSW9bGv9NQ", sp("ab67616d0000e1a306ca06e8ace3ebfce25f43b2"), "2019", 2, "single"],
    ["Small Spaces", BC + "/album/small-spaces-2", art("a4052672496"), "2019", 7, "album"],
    ["Butterfly", BC + "/track/butterfly", art("a1295907533"), "2019", 1, "single"],
    ["NOT YET", BC + "/album/not-yet", art("a3088710705"), "2019", 10, "album"],
    ["\"Not Yet\" Singles", BC + "/album/not-yet-singles", art("a1545192938"), "2019", 3, "single"],
    ["Fun", SP + "3QnwD9bTADTkWNUKd63i7p", sp("ab67616d0000e1a33cf94bcfcecf8ba04dede9e7"), "2018", 1, "single"],
    ["PULP", BC + "/album/pulp-2", art("a0442509984"), "2018", 12, "album"],
    ["ADOLESCENCE", BC + "/album/adolescence", art("a1176703619"), "2018", 15, "album"],
    ["cry 1", BC + "/track/cry-1", art("a1491784121"), "2017", 1, "single"]
  ];
  function kind(r){ return r[5] || (r[4] >= 7 ? "album" : r[4] >= 4 ? "ep" : "single"); }
  var KINDS = [["all", "ALL"], ["album", "ALBUMS"], ["ep", "EPS"], ["single", "SINGLES"]], filter = "all";
  function esc(t){ return String(t).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]; }); }

  var crate = document.getElementById("dccraterecs");
  function onSpotify(r){ return r[1].indexOf("open.spotify.com") >= 0; }
  function meta(r){ var k = kind(r); return r[3].slice(0, 4) + " · " + (k === "album" ? "ALBUM" : k === "ep" ? "EP" : "SINGLE") + (r[4] > 1 ? " · " + r[4] + " SONGS" : ""); }
  function render(){
    var shelfRecs = RELEASES.filter(onSpotify), old = RELEASES.filter(function(r){ return !onSpotify(r); });
    var list = shelfRecs.filter(function(r){ return filter === "all" || kind(r) === filter; });
    tabs.innerHTML = KINDS.map(function(k){
      var n = k[0] === "all" ? shelfRecs.length : shelfRecs.filter(function(r){ return kind(r) === k[0]; }).length;
      return '<button type="button" class="ch-tab" data-k="' + k[0] + '" aria-pressed="' + (k[0] === filter) + '">' + k[1] + ' ' + n + '</button>';
    }).join("");
    // the shelf: one cubby per record, wrapping onto as many rows as it takes
    shelf.innerHTML = list.map(function(r, i){
      return '<div class="cubby"><a class="rec" href="' + esc(r[1]) + '" target="_blank" rel="noopener" style="--d:' + (i * 40) + 'ms" title="' + esc(r[0]) + '">' +
        '<span class="disc" style="--art:url(\'' + esc(r[2]) + '\')"></span><img src="' + esc(r[2]) + '" alt="' + esc(r[0]) + ' cover" loading="lazy" width="140" height="140"></a>' +
        '<span class="tag"><span class="t">' + esc(r[0].toUpperCase()) + '</span><span class="m">' + meta(r) + '</span></span></div>';
    }).join("");
    // the crate: Bandcamp-only records sticking up out of the box, a little crooked
    crate.innerHTML = old.map(function(r, i){
      var rot = ((i * 37) % 11 - 5) * 1.2;
      return '<a class="crec" href="' + esc(r[1]) + '" target="_blank" rel="noopener" style="--d:' + (i * 60) + 'ms;--r:' + rot.toFixed(1) + 'deg" title="' + esc(r[0]) + '">' +
        '<img src="' + esc(r[2]) + '" alt="' + esc(r[0]) + ' cover" loading="lazy" width="120" height="120"><span class="ct">' + esc(r[0].toUpperCase()) + ' · ' + r[3] + '</span></a>';
    }).join("");
    count.textContent = shelfRecs.length + " on the shelf · " + old.length + " in the crate";
  }
  tabs.addEventListener("click", function(e){
    var b = e.target.closest(".ch-tab"); if (!b) return;
    filter = b.dataset.k; render();
  });
  render();
  // replay the entrance each time the window opens
  window.smittyDisco = {replay: function(){ render(); var w = document.getElementById("dcwin"); w.classList.remove("sweep"); void w.offsetWidth; w.classList.add("sweep"); }};
})();
