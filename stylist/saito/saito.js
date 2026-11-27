// 斎藤さんのブログ（紹介ページ・ブログ一覧・記事ページで共通の動き）
//  - #saito-cards があれば記事のカードを出す（data-limit で数をしぼる。0 ならぜんぶ・カテゴリーで絞れる）
//  - #saito-writer があれば「斎藤さん専用：ブログを書く」箱を出す（合言葉が要る）
//  - #saito-article があれば、記事ページの「リンクをコピー」と、斎藤さんの端末なら「編集・消す」
(() => {
  const API = "/api/saito/posts", KEY = "saitoPostPass", DRAFT = "saitoDraft";
  const $ = (s, root = document) => root.querySelector(s);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const img = (k) => "/api/saito/img/" + encodeURIComponent(k);
  const ymd = (iso) => { const d = new Date(iso); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")]; };
  const plain = (t, n = 90) => { t = String(t || "").replace(/^##\s+/gm, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n) + "…" : t; };
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };

  // 本文の書き方（サーバーと同じ決まり）: 空行で段落、「## 」で見出し、**太字**、URL はリンク
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/https?:\/\/[^\s<>"'（）「」、。]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener nofollow ugc" class="ul-soft text-moss">${u}</a>`);
  const renderBody = (text) => String(text || "").replace(/\r\n?/g, "\n").split(/\n{2,}/).map((b) => {
    const lines = b.split("\n").filter((l, i, a) => l.trim() || (i > 0 && i < a.length - 1));
    if (!lines.length) return "";
    let out = "";
    if (/^##\s+/.test(lines[0])) out += `<h2>${inline(lines.shift().replace(/^##\s+/, ""))}</h2>`;
    if (lines.length) out += `<p>${lines.map(inline).join("<br>")}</p>`;
    return out;
  }).join("\n");

  let posts = [], cats = ["お知らせ", "ヘアスタイル", "カラー", "ヘアケア", "日々のこと"], owner = false, pass = "", writer = null;
  const onOwner = [];
  async function call(body) {
    const r = await fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign({ pass }, body)) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `うまくいきませんでした（${r.status}）`);
    return j;
  }
  async function fetchPosts() {
    try { const r = await fetch(API, { cache: "no-store" }); const j = r.ok ? await r.json() : {}; posts = Array.isArray(j.posts) ? j.posts : []; if (Array.isArray(j.cats)) cats = j.cats; } catch (e) { posts = []; }
  }
  async function unlock(p) {
    p = String(p == null ? ls.get(KEY) || "" : p).trim();
    if (!p) return false;
    const keep = pass; pass = p;
    try { await call({ action: "check" }); owner = true; onOwner.forEach((f) => f()); return true; } catch (e) { pass = keep; return false; }
  }
  async function removePost(p, after) {
    if (!confirm(`「${p.title}」を消しますか？（もとに戻せません）`)) return;
    try { await call({ action: "delete", id: p.id }); after(); } catch (e) { alert(e.message); }
  }

  // ---- カード（レトアのブログ一覧と同じ形） ----
  let redraw = () => {};
  function card(p) {
    const art = mk("article", "post-card group"), a = mk("a", "block");
    a.href = `/stylist/saito/blog/${p.id}/`;
    const fig = mk("figure", "overflow-hidden rounded-sm mb-5 aspect-[3/2]" + ((p.imgs || []).length ? "" : " saito-noimg"));
    if ((p.imgs || []).length) { const im = mk("img", "card-img w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"); im.src = img(p.imgs[0]); im.alt = p.title; im.loading = "lazy"; im.decoding = "async"; fig.append(im); }
    else fig.append(mk("span", "", "Journal"));
    const meta = mk("div", "flex items-center gap-3 mb-3"), [y, m, d] = ymd(p.at), tm = mk("time", "text-[11px] tracking-[0.08em] text-clay", `${y}.${m}.${d}`);
    tm.dateTime = `${y}-${m}-${d}`;
    meta.append(mk("span", "text-[10px] tracking-widejp text-moss border border-haze rounded-full px-3 py-1", p.category || "日々のこと"), tm);
    const more = mk("span", "inline-flex items-center gap-2 mt-4 text-xs tracking-[0.1em] text-clay group-hover:text-ink transition-colors", "続きを読む ");
    more.append(mk("i", "fa-solid fa-arrow-right text-[10px]"));
    a.append(fig, meta, mk("h2", "font-mincho text-lg md:text-xl leading-[1.6] text-ink mb-3 group-hover:text-moss transition-colors", p.title), mk("p", "text-sm text-sumi leading-[1.9]", plain(p.text)), more);
    art.append(a);
    if (owner) {
      const t = mk("div", "saito-tools"), e = mk("button", "", "編集する"), x = mk("button", "del", "消す");
      e.type = x.type = "button";
      e.onclick = () => writer ? writer.edit(p) : (location.href = `/stylist/saito/blog/?edit=${p.id}#write`);
      x.onclick = () => removePost(p, async () => { await fetchPosts(); redraw(); });
      t.append(e, x); art.append(t);
    }
    return art;
  }
  function initCards() {
    const box = $("#saito-cards"); if (!box) return;
    const limit = Number(box.dataset.limit || 0), step = 10, catBox = $("#saito-cats"), empty = $("#saito-empty"), more = $("#saito-more"), all = $("#saito-all");
    let cat = "", shown = 0;
    const list = () => posts.filter((p) => !cat || p.category === cat);
    function draw(reset) {
      if (reset) { box.textContent = ""; shown = 0; }
      const l = list(), n = limit || step;
      for (const p of l.slice(shown, shown + n)) box.append(card(p));
      shown = Math.min(l.length, shown + n);
      if (more) more.hidden = !!limit || shown >= l.length;
      if (empty) empty.hidden = l.length > 0;
      if (all) all.hidden = !posts.length;
    }
    function drawCats() {
      if (!catBox) return;
      catBox.textContent = "";
      const used = ["", ...cats.filter((c) => posts.some((p) => p.category === c))];
      catBox.hidden = used.length <= 2;
      used.forEach((c) => { const b = mk("button", "", c || "すべて"); b.type = "button"; b.setAttribute("aria-pressed", String(c === cat)); b.onclick = () => { cat = c; drawCats(); draw(true); }; catBox.append(b); });
    }
    if (more) more.onclick = () => draw(false);
    redraw = () => { if (cat && !posts.some((p) => p.category === cat)) cat = ""; drawCats(); draw(true); };
    onOwner.push(() => draw(true));
    redraw();
  }

  // ---- 斎藤さん専用の「書く」箱 ----
  function shrink(file) {      // 写真はスマホの中で小さくしてから送る（長い辺 1600px・JPEG）
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        let q = 0.85, side = 1600, out = "";
        for (let i = 0; i < 6; i++) {
          const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
          c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
          out = c.toDataURL("image/jpeg", q); if (out.length * 0.75 <= 1_100_000) break; q -= 0.1; side = Math.round(side * 0.85);
        }
        URL.revokeObjectURL(url); resolve(out);
      };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error("この写真は読めませんでした")); };
      im.src = url;
    });
  }
  function initWriter() {
    const host = $("#saito-writer"); if (!host) return null;
    host.innerHTML = `
<details class="write" id="write">
  <summary>斎藤さん専用：ブログを書く</summary>
  <form novalidate autocomplete="on">
    <label class="f-label" for="w-pass">合言葉</label>
    <input class="f-input" id="w-pass" name="password" type="password" autocomplete="current-password" />
    <label class="f-note" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="w-remember" /> この端末で覚えておく（覚えておくと、記事に「編集する・消す」が出ます）</label>
    <div class="f-editing" id="w-editing" hidden><span id="w-editing-t"></span><button type="button" class="f-ghost" id="w-cancel">編集をやめる</button></div>
    <label class="f-label" for="w-cat">カテゴリー</label>
    <select class="f-input" id="w-cat"></select>
    <label class="f-label" for="w-title">タイトル <span class="f-note">（60字まで）</span></label>
    <input class="f-input" id="w-title" maxlength="60" />
    <label class="f-label" for="w-text">本文</label>
    <div class="f-bar"><button type="button" id="w-h">見出し</button><button type="button" id="w-b">太字</button></div>
    <textarea class="f-input" id="w-text" maxlength="5000"></textarea>
    <p class="f-note"><span id="w-count">0</span> / 5000字　・空行で段落が分かれます　・「## 」で始まる行は見出し　・**ではさむ**と太字　・URLはそのままリンクになります</p>
    <span class="f-label">写真 <span class="f-note">（8枚まで・1枚目がカバー。写真をタップすると1枚目にできます）</span></span>
    <label class="f-pick">写真をえらぶ<input id="w-pics" type="file" accept="image/*" multiple hidden /></label>
    <div class="thumbs" id="w-thumbs"></div>
    <div class="f-preview" id="w-preview" hidden></div>
    <div class="f-row"><button type="button" class="f-ghost" id="w-pv">プレビュー</button><button class="f-send" id="w-send" type="submit">投稿する</button></div>
    <p class="f-note" id="w-draft" hidden></p>
    <div class="f-msg" id="w-msg" role="status"></div>
  </form>
</details>`;
    const g = (id) => document.getElementById(id), form = $("form", host), photos = [];
    let editing = null;
    cats.forEach((c) => { const o = mk("option", "", c); o.value = c; g("w-cat").append(o); });
    g("w-cat").value = "日々のこと";
    const say = (t, ok) => { const m = g("w-msg"); m.textContent = t; m.className = "f-msg " + (ok ? "ok" : "ng"); };
    const count = () => { g("w-count").textContent = g("w-text").value.length; };
    const saved = ls.get(KEY); if (saved) { g("w-pass").value = saved; g("w-remember").checked = true; }

    // 下書き（文だけ・この端末に）
    const saveDraft = () => { if (editing) return; const d = { t: g("w-title").value, b: g("w-text").value, c: g("w-cat").value }; if (d.t || d.b) ls.set(DRAFT, JSON.stringify(d)); else ls.del(DRAFT); };
    try { const d = JSON.parse(ls.get(DRAFT) || "null"); if (d && (d.t || d.b)) { g("w-title").value = d.t || ""; g("w-text").value = d.b || ""; if (cats.includes(d.c)) g("w-cat").value = d.c; g("w-draft").hidden = false; g("w-draft").textContent = "前に書きかけだった文を戻しました。"; } } catch (e) {}
    count();
    ["w-title", "w-text", "w-cat"].forEach((id) => g(id).addEventListener("input", () => { count(); saveDraft(); }));

    // 見出し・太字
    g("w-h").onclick = () => {
      const t = g("w-text"), s = t.selectionStart, v = t.value, a = v.lastIndexOf("\n", s - 1) + 1;
      if (v.startsWith("## ", a)) { t.value = v.slice(0, a) + v.slice(a + 3); t.setSelectionRange(Math.max(a, s - 3), Math.max(a, s - 3)); }
      else { t.value = v.slice(0, a) + "## " + v.slice(a); t.setSelectionRange(s + 3, s + 3); }
      t.focus(); count(); saveDraft();
    };
    g("w-b").onclick = () => {
      const t = g("w-text"), s = t.selectionStart, e = t.selectionEnd, v = t.value, inner = v.slice(s, e) || "太字";
      t.value = v.slice(0, s) + "**" + inner + "**" + v.slice(e); t.setSelectionRange(s + 2, s + 2 + inner.length); t.focus(); count(); saveDraft();
    };

    // 写真
    function thumbs() {
      const box = g("w-thumbs"); box.textContent = "";
      photos.forEach((p, i) => {
        const d = mk("div", "thumb"), im = mk("img"), x = mk("button", "x", "×");
        im.src = p.key ? img(p.key) : p.data; im.alt = "写真 " + (i + 1);
        if (i > 0) { im.style.cursor = "pointer"; im.onclick = () => { photos.unshift(...photos.splice(i, 1)); thumbs(); }; }
        x.type = "button"; x.setAttribute("aria-label", "この写真をはずす"); x.onclick = () => { photos.splice(i, 1); thumbs(); };
        d.append(im, x); if (i === 0) d.append(mk("span", "cv", "カバー")); box.append(d);
      });
    }
    g("w-pics").addEventListener("change", async (e) => {
      const files = [...e.target.files]; e.target.value = "";
      for (const f of files) {
        if (photos.length >= 8) { say("写真は8枚までです", false); break; }
        try { photos.push({ data: await shrink(f) }); } catch (err) { say(err.message, false); }
      }
      thumbs();
    });

    // プレビュー（記事ページと同じ書き方で見る）
    function preview() {
      const pv = g("w-preview"); pv.textContent = "";
      const [y, m, d] = ymd(editing ? editing.at : new Date().toISOString()), meta = mk("div", "flex items-center gap-3");
      meta.append(mk("span", "text-[10px] tracking-widejp text-moss border border-haze rounded-full px-3 py-1", g("w-cat").value), mk("span", "text-[11px] tracking-[0.08em] text-clay", `${y}.${m}.${d}`));
      pv.append(meta, mk("h3", "", g("w-title").value || "（タイトル）"));
      if (photos[0]) { const c = mk("img", "pv-cover"); c.src = photos[0].key ? img(photos[0].key) : photos[0].data; c.alt = ""; pv.append(c); }
      const body = mk("div", "article-body text-[15px] text-sumi"); body.innerHTML = renderBody(g("w-text").value) || "<p>（本文）</p>"; pv.append(body);
      if (photos.length > 1) { const gal = mk("div", "saito-gallery"); photos.slice(1).forEach((p) => { const i2 = mk("img"); i2.src = p.key ? img(p.key) : p.data; i2.alt = ""; gal.append(i2); }); pv.append(gal); }
    }
    g("w-pv").onclick = () => { const pv = g("w-preview"); pv.hidden = !pv.hidden; g("w-pv").textContent = pv.hidden ? "プレビュー" : "プレビューを閉じる"; if (!pv.hidden) preview(); };
    form.addEventListener("input", () => { if (!g("w-preview").hidden) preview(); });

    // 合言葉
    const remember = () => { if (g("w-remember").checked) ls.set(KEY, pass); else ls.del(KEY); };
    g("w-pass").addEventListener("change", async () => { if (await unlock(g("w-pass").value)) remember(); });
    g("w-remember").addEventListener("change", () => { if (owner) remember(); });
    g("write").addEventListener("toggle", () => { if (g("write").open && !owner && g("w-pass").value.trim()) unlock(g("w-pass").value); });

    function reset() {
      editing = null; g("w-editing").hidden = true; g("w-send").textContent = "投稿する";
      g("w-title").value = ""; g("w-text").value = ""; g("w-cat").value = "日々のこと"; photos.length = 0; thumbs(); count();
      g("w-preview").hidden = true; g("w-pv").textContent = "プレビュー"; g("w-draft").hidden = true;
    }
    g("w-cancel").onclick = () => { reset(); try { const d = JSON.parse(ls.get(DRAFT) || "null"); if (d) { g("w-title").value = d.t || ""; g("w-text").value = d.b || ""; if (cats.includes(d.c)) g("w-cat").value = d.c; count(); } } catch (e) {} say("編集をやめました。", true); };

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const p0 = g("w-pass").value.trim();
      if (!p0) return say("合言葉を入れてください", false);
      if (!g("w-title").value.trim()) return say("タイトルを書いてください", false);
      if (!g("w-text").value.trim()) return say("本文を書いてください", false);
      g("w-send").disabled = true;
      try {
        if (!owner || pass !== p0) { if (!(await unlock(p0))) throw new Error("合言葉がちがいます"); }
        remember();
        const todo = photos.filter((p) => !p.key);
        for (const [n, p] of todo.entries()) { say(`写真を送っています（${n + 1} / ${todo.length}）…`, true); p.key = (await call({ action: "upload", image: { type: "image/jpeg", data: p.data } })).key; delete p.data; }
        say("保存しています…", true);
        const r = await call({ action: "save", id: editing ? editing.id : undefined, title: g("w-title").value.trim(), category: g("w-cat").value, text: g("w-text").value, imgs: photos.map((p) => p.key) });
        const wasEdit = !!editing; if (!wasEdit) ls.del(DRAFT);
        if (/[?&]edit=/.test(location.search)) history.replaceState(null, "", location.pathname);
        reset(); await fetchPosts(); redraw();
        const m = g("w-msg"); m.className = "f-msg ok"; m.textContent = wasEdit ? "直しました。 " : "投稿しました。ブログに出ています。 ";
        const a = mk("a", "ul-soft text-moss", "記事を見る"); a.href = `/stylist/saito/blog/${r.post.id}/`; m.append(a);
      } catch (err) { say(err.message, false); }
      g("w-send").disabled = false;
    });

    return {
      edit(p) {
        editing = p; g("write").open = true; g("w-editing").hidden = false; g("w-editing-t").textContent = `「${p.title}」を編集中`;
        g("w-title").value = p.title; g("w-text").value = p.text; g("w-cat").value = cats.includes(p.category) ? p.category : "日々のこと";
        photos.length = 0; (p.imgs || []).forEach((k) => photos.push({ key: k })); thumbs(); count(); g("w-send").textContent = "直して保存する"; g("w-draft").hidden = true;
        g("write").scrollIntoView({ block: "start" });
      },
    };
  }

  // ---- 記事ページ ----
  function initArticle() {
    const art = $("#saito-article"); if (!art) return;
    const cp = $(".saito-share-copy", art);
    if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(cp.dataset.url); $("span", cp).textContent = "コピーしました"; $("i", cp).hidden = false; } catch (e) { prompt("このリンクをコピーしてください", cp.dataset.url); } };
    onOwner.push(() => {
      const box = $(".saito-owner", art); if (!box || box.childElementCount) return;
      const e = mk("button", "", "編集する"), x = mk("button", "del", "消す"); e.type = x.type = "button";
      e.onclick = () => { location.href = `/stylist/saito/blog/?edit=${art.dataset.id}#write`; };
      x.onclick = () => removePost({ id: art.dataset.id, title: $("h1", art).textContent }, () => { location.href = "/stylist/saito/blog/"; });
      box.append(e, x);
    });
  }

  async function main() {
    initArticle();
    const needPosts = $("#saito-cards") || $("#saito-writer");
    if (needPosts) await fetchPosts();
    writer = initWriter();
    initCards();
    await unlock();
    const q = new URLSearchParams(location.search).get("edit");
    if (q && writer && owner) { const p = posts.find((x) => x.id === q); if (p) writer.edit(p); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", main); else main();
})();
