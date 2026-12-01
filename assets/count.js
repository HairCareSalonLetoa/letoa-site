/* ホームページの「見られた数」を数える。
   送るのは「見たページ・来る前のサイトの名前・入口の印・押したボタンの種類・見ていた秒数・ページのどこまで見たか」だけ。
   クッキーは使わず、個人は特定しない（見ていた秒数に付ける番号は、ページを開くたびに作る使い捨て）。
   /stats/ で「この端末で見たぶんは数えない」にした端末では、何も送らない。 */
(function () {
  try {
    if (navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent)) return;
    if (localStorage.getItem("letoa_nocount") === "1") return;
  } catch (e) {}
  function send(o) {
    var b = JSON.stringify(o);
    try { if (navigator.sendBeacon && navigator.sendBeacon("/api/hit", new Blob([b], { type: "text/plain" }))) return; } catch (e) {}
    try { fetch("/api/hit", { method: "POST", body: b, keepalive: true, headers: { "content-type": "text/plain" } }); } catch (e) {}
  }
  var ref = "";
  try { var r = new URL(document.referrer); if (r.hostname !== location.hostname) ref = r.hostname; } catch (e) {}
  var n = 0;
  try { if (!sessionStorage.getItem("letoa_s")) { sessionStorage.setItem("letoa_s", "1"); n = 1; } } catch (e) {}
  // 入口の印：配るリンクの最後に「?from=gbp」などを付けると、その入口から来たと分かる。印は読んだあと URL から消す
  var f = "";
  try {
    var q = new URLSearchParams(location.search), t = (q.get("from") || "").toLowerCase();
    if (/^[a-z0-9-]{1,16}$/.test(t)) { f = t; try { sessionStorage.setItem("letoa_f", t); } catch (e) {} }
    if (q.has("from") && history.replaceState) {
      q.delete("from"); var rest = q.toString();
      history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
    }
  } catch (e) {}
  if (!f) { try { f = sessionStorage.getItem("letoa_f") || ""; } catch (e) {} }
  send({ t: "v", p: location.pathname, r: ref, n: n, f: f });

  function kind(a) {
    var h = a.getAttribute("href") || "";
    if (/^tel:/i.test(h)) return "tel";
    if (/^mailto:/i.test(h)) return "mail";
    var u; try { u = new URL(a.href); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol) || u.hostname === location.hostname) return null;
    var host = u.hostname;
    if (/(^|\.)hotpepper\.jp$/.test(host)) return "hpb";
    if (/(^|\.)lin\.ee$|(^|\.)line\.me$/.test(host)) return "line";
    if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
    if (/(^|\.)base\.shop$|(^|\.)thebase\.in$/.test(host)) return "base";
    if (/(^|\.)goo\.gl$/.test(host) || (/(^|\.)google\.[a-z.]+$/.test(host) && /\/maps/.test(u.pathname))) return "map";
    return "out";
  }
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    var k = kind(a);
    if (k) send({ t: "c", p: location.pathname, k: k, f: f });
  }, true);

  // ---- 見ていた時間と、ページのどこまで見たか（2026-12-01 ボブ「どこのページが長い時間見られたか」）----
  // 数えるのは「画面に出ていて、3分以内に操作（画面を動かす・タップなど）があった」秒だけ。開きっぱなしの時間は数えない。
  // 画面を離れたとき（ほかのアプリ・タブ・ページへ移る）に、前に送ってから増えたぶんを送る。
  var vid = Math.random().toString(36).slice(2, 10) || "v0", act = 0, sent = 0, last = Date.now(), deep = -1;
  var secs = [].slice.call(document.querySelectorAll("section[id]"));
  ["scroll", "pointerdown", "keydown", "touchstart", "wheel", "mousemove"].forEach(function (ev) {
    window.addEventListener(ev, function () { last = Date.now(); }, { passive: true, capture: true });
  });
  setInterval(function () {
    if (document.visibilityState === "visible" && Date.now() - last < 180000) act++;
  }, 1000);
  function reach(i) { if (i > deep) deep = i; }
  if (secs.length && "IntersectionObserver" in window) {
    // 画面の上から65%の所まで入ってきた場所を「見た」とする
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) reach(secs.indexOf(e.target)); });
    }, { rootMargin: "0px 0px -35% 0px" });
    secs.forEach(function (s) { io.observe(s); });
    window.addEventListener("scroll", function () {      // いちばん下まで来たら、最後の場所まで見たことにする
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) reach(secs.length - 1);
    }, { passive: true });
  }
  function flush() {
    var d = Math.min(act - sent, 1800);
    if (d < 1) return;
    sent = act;
    var id = deep >= 0 && secs[deep] ? String(secs[deep].id).toLowerCase() : "";
    send({ t: "d", p: location.pathname, s: d, di: deep, id: /^[a-z0-9-]{1,24}$/.test(id) ? id : "", vid: vid });
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(); else last = Date.now(); });
  window.addEventListener("pagehide", flush);
})();
