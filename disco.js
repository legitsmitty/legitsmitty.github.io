// Discography: every Legit Smitty release on a record shelf that sweeps in across the screen.
// Covers come from Bandcamp's image server; clicking a record opens its page.
(function(){
  var shelf = document.getElementById("dcshelf"), tabs = document.getElementById("dctabs"), count = document.getElementById("dccount");
  if (!shelf) return;
  var BC = "https://legitsmitty.bandcamp.com";
  function art(id){ return "https://f4.bcbits.com/img/" + id + "_2.jpg"; }   // 350px covers
  // [title, link, cover, release date, tracks]   (tracks 0 = a single track)
  var RELEASES = [
    ["This Living Ain't That Hard", "https://shop.spotify.com/en/artist/1jzrVsvcSp4J1n5OctWBEu/product/legit-smitty-this-living-aint-that-hard-vinyl", "/img/new-record.jpg", "2026-11-01", 0, "album"],
    ["Losin You'", BC + "/track/losin-you-2", art("a0217952119"), "2026-02-27", 0],
    ["Hellbent", BC + "/album/hellbent-ep", art("a0284346935"), "2025-11-21", 6],
    ["Good Grief", BC + "/album/good-grief", art("a3214234746"), "2024-07-31", 8],
    ["Yours Truly,", BC + "/album/yours-truly", art("a4111475047"), "2024-02-12", 4],
    ["Medicine Songs", BC + "/album/medicine-songs", art("a1647152430"), "2023-03-09", 10],
    ["Pleased as Punch", BC + "/track/pleased-as-punch", art("a3147889008"), "2022-10-01", 0],
    ["Two Cents / Buffalo", BC + "/album/two-cents-buffalo", art("a1251548123"), "2022-07-07", 2],
    ["New House, Same Neighborhood", BC + "/album/new-house-same-neighborhood", art("a1567419267"), "2022-06-23", 6],
    ["Can Your Love Cover Me?", BC + "/track/can-your-love-cover-me", art("a3234447710"), "2022-06-23", 0],
    ["Goodwill Steeple", BC + "/album/goodwill-steeple", art("a1048553605"), "2021-02-11", 5],
    ["Wasteland Tapes", BC + "/album/wasteland-tapes", art("a1654621741"), "2020-07-03", 6],
    ["Coffee", BC + "/track/coffee", art("a4056588758"), "2020-05-01", 0],
    ["Headstart (Live)", BC + "/track/headstart-live", art("a0872336023"), "2020-03-27", 0],
    ["Holy Sounds", BC + "/track/holy-sounds", art("a2581009349"), "2019-10-11", 0],
    ["Summer Sampler", BC + "/album/summer-sampler-singles", art("a3318001218"), "2019-06-18", 2],
    ["Small Spaces", BC + "/album/small-spaces-2", art("a4052672496"), "2019-04-24", 7],
    ["Butterfly", BC + "/track/butterfly", art("a1295907533"), "2019-03-17", 0],
    ["NOT YET", BC + "/album/not-yet", art("a3088710705"), "2019-01-24", 10],
    ["\"Not Yet\" Singles", BC + "/album/not-yet-singles", art("a1545192938"), "2019-01-08", 3],
    ["PULP", BC + "/album/pulp-2", art("a0442509984"), "2018-06-15", 12],
    ["ADOLESCENCE", BC + "/album/adolescence", art("a1176703619"), "2018-02-15", 15],
    ["cry 1", BC + "/track/cry-1", art("a1491784121"), "2017-10-07", 0]
  ];
  function kind(r){ return r[5] || (r[4] >= 7 ? "album" : r[4] >= 4 ? "ep" : "single"); }
  var KINDS = [["all", "ALL"], ["album", "ALBUMS"], ["ep", "EPS"], ["single", "SINGLES"]], filter = "all";
  function esc(t){ return String(t).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]; }); }

  function render(){
    var list = RELEASES.filter(function(r){ return filter === "all" || kind(r) === filter; });
    tabs.innerHTML = KINDS.map(function(k){
      var n = k[0] === "all" ? RELEASES.length : RELEASES.filter(function(r){ return kind(r) === k[0]; }).length;
      return '<button type="button" class="ch-tab" data-k="' + k[0] + '" aria-pressed="' + (k[0] === filter) + '">' + k[1] + ' ' + n + '</button>';
    }).join("");
    shelf.innerHTML = list.map(function(r, i){
      var k = kind(r), meta = r[3].slice(0, 4) + " · " + (k === "album" ? "ALBUM" : k === "ep" ? "EP" : "SINGLE") + (r[4] > 1 ? " · " + r[4] + " SONGS" : "");
      return '<a class="rec" href="' + esc(r[1]) + '" target="_blank" rel="noopener" style="--d:' + (i * 45) + 'ms" title="' + esc(r[0]) + '">' +
        '<span class="sleeve"><span class="disc" style="--art:url(\'' + esc(r[2]) + '\')"></span><img src="' + esc(r[2]) + '" alt="' + esc(r[0]) + ' cover" loading="lazy" width="150" height="150"></span>' +
        '<span class="t">' + esc(r[0].toUpperCase()) + '</span><span class="m">' + meta + '</span></a>';
    }).join("");
    count.textContent = list.length + (list.length === 1 ? " release" : " releases");
  }
  tabs.addEventListener("click", function(e){
    var b = e.target.closest(".ch-tab"); if (!b) return;
    filter = b.dataset.k; render(); shelf.scrollLeft = 0;
  });
  // mouse wheel scrolls the shelf sideways
  shelf.addEventListener("wheel", function(e){
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && shelf.scrollWidth > shelf.clientWidth){ shelf.scrollLeft += e.deltaY; e.preventDefault(); }
  }, {passive: false});
  render();
  // replay the entrance each time the window opens
  window.smittyDisco = {replay: function(){ render(); var w = document.getElementById("dcwin"); w.classList.remove("sweep"); void w.offsetWidth; w.classList.add("sweep"); }};
})();
