// 齊藤さんのブログの共通部分（Netlify Functions から読む）
// 保存先: Netlify Blobs の「saito-posts」（投稿のたびにサイトを作り直さない）
// 合言葉: Netlify の環境変数 SAITO_POST_PASSCODE（コードには書かない）
import crypto from "node:crypto";

export const LIMIT = { title: 60, text: 5000, imgs: 8, imgBytes: 1_200_000, keep: 300, fails: 10, failWindowMs: 15 * 60_000, pendingMs: 24 * 3600_000 };
export const CATS = ["お知らせ", "ヘアスタイル", "カラー", "ヘアケア", "日々のこと"];
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const IMG_KEY = /^\d{14}-[0-9a-f]{6}\.(jpg|png|webp)$/;
export const POST_ID = /^\d{14}-[0-9a-f]{6}$/;

export async function store() {
  if (globalThis.__SAITO_STORE__) return globalThis.__SAITO_STORE__;      // PC の中で試すときだけ
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: "saito-posts", consistency: "strong" });
}

export const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });

const env = (k) => globalThis.Netlify?.env?.get?.(k) ?? process.env[k];
const hash = (s) => crypto.createHash("sha256").update(String(s)).digest();
const norm = (s) => String(s || "").normalize("NFKC").trim();      // 半角カナ・全角英数で打っても同じに扱う
const newId = () => new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14) + "-" + crypto.randomBytes(3).toString("hex");

// 合言葉のまちがいは「つないできた人ごと」に数える（ほかの人がまちがえても、齊藤さんは止まらない）
export async function checkPass(s, pass, who = "") {
  const secret = norm(env("SAITO_POST_PASSCODE"));
  pass = norm(pass);
  if (secret.length < 6) return { status: 503, error: "投稿の準備がまだです（合言葉が設定されていません）" };
  const now = Date.now(), key = "fails/" + hash("ip:" + who).toString("hex").slice(0, 32);
  const fails = ((await s.get(key, { type: "json" })) || []).filter((t) => now - t < LIMIT.failWindowMs);
  if (fails.length >= LIMIT.fails) return { status: 429, error: "合言葉のまちがいが続いたので、15分ほど待ってから、もう一度どうぞ" };
  if (!pass || !crypto.timingSafeEqual(hash(pass), hash(secret))) {
    fails.push(now);
    await s.setJSON(key, fails);
    return { status: 401, error: "合言葉がちがいます" };
  }
  return null;
}

function looksLike(buf, type) {
  if (type === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (type === "image/png") return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (type === "image/webp") return buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP";
  return false;
}

export async function readPosts(s) {
  const list = await s.get("index", { type: "json" });
  return Array.isArray(list) ? list : [];
}

// ---- 写真: 1枚ずつ先に送って、記事を保存するときに使う。24時間使われなければ消す ----
async function pending(s) { return ((await s.get("pending", { type: "json" })) || []).filter((p) => p && IMG_KEY.test(p.key)); }
async function sweep(s, list) {
  const now = Date.now(), keep = [];
  for (const p of list) { if (now - p.at > LIMIT.pendingMs) await s.delete("img/" + p.key); else keep.push(p); }
  return keep;
}
export async function uploadImage(s, im) {
  const ext = TYPES[im && im.type];
  if (!ext) return json({ error: "写真は JPEG・PNG・WebP だけです" }, 400);
  const buf = Buffer.from(String(im.data || "").replace(/^data:[^,]*,/, ""), "base64");
  if (!buf.length || buf.length > LIMIT.imgBytes) return json({ error: "写真が大きすぎます（1枚 1.2MB まで）" }, 400);
  if (!looksLike(buf, im.type)) return json({ error: "写真のファイルが読めませんでした" }, 400);
  const list = await sweep(s, await pending(s));
  if (list.length >= 60) return json({ error: "送ったままの写真が多すぎます。少し時間をおいてください" }, 429);
  const key = `${newId()}.${ext}`;
  await s.set("img/" + key, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), { metadata: { type: im.type } });
  list.push({ key, at: Date.now() });
  await s.setJSON("pending", list);
  return json({ ok: true, key }, 201);
}

function fields(body) {
  const title = String(body.title || "").replace(/\s+/g, " ").trim();
  const text = String(body.text || "").replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").replace(/\n{4,}/g, "\n\n\n").trim();
  const category = CATS.includes(body.category) ? body.category : "日々のこと";
  const imgs = Array.isArray(body.imgs) ? body.imgs.map(String) : [];
  if (!title) return { error: "タイトルを書いてください" };
  if (title.length > LIMIT.title) return { error: `タイトルは${LIMIT.title}字までです` };
  if (!text) return { error: "本文を書いてください" };
  if (text.length > LIMIT.text) return { error: `本文は${LIMIT.text}字までです` };
  if (imgs.length > LIMIT.imgs) return { error: `写真は${LIMIT.imgs}枚までです` };
  if (new Set(imgs).size !== imgs.length || imgs.some((k) => !IMG_KEY.test(k))) return { error: "写真の指定がおかしいです" };
  return { title, text, category, imgs };
}

export async function savePost(s, body) {
  const f = fields(body);
  if (f.error) return json({ error: f.error }, 400);
  const list = await readPosts(s), pend = await pending(s), pendKeys = new Set(pend.map((p) => p.key));
  const editing = body.id ? list.find((x) => x.id === body.id) : null;
  if (body.id && !editing) return json({ error: "その記事は見つかりませんでした" }, 404);
  const mine = new Set(editing ? editing.imgs || [] : []);
  if (f.imgs.some((k) => !pendKeys.has(k) && !mine.has(k))) return json({ error: "写真がもう一度必要です（送ってから時間がたちすぎたかもしれません）" }, 400);
  let post;
  if (editing) {
    for (const k of mine) if (!f.imgs.includes(k)) await s.delete("img/" + k);
    post = Object.assign(editing, f, { updated: new Date().toISOString() });
  } else {
    post = { id: newId(), at: new Date().toISOString(), ...f };
    list.unshift(post);
  }
  const old = list.splice(LIMIT.keep);
  await s.setJSON("index", list);
  await s.setJSON("pending", pend.filter((p) => !f.imgs.includes(p.key)));
  for (const p of old) for (const k of p.imgs || []) await s.delete("img/" + k);
  return json({ ok: true, post }, editing ? 200 : 201);
}

export async function deletePost(s, id) {
  const list = await readPosts(s);
  const p = list.find((x) => x.id === id);
  if (!p) return json({ error: "その記事は見つかりませんでした" }, 404);
  await s.setJSON("index", list.filter((x) => x.id !== id));
  for (const k of p.imgs || []) await s.delete("img/" + k);
  return json({ ok: true, deleted: id });
}

// ---- 本文の書き方: 空行で段落、「## 」で見出し、**太字**、URL はリンク（ほかの HTML は文字のまま） ----
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function inline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/https?:\/\/[^\s<>"'（）「」、。]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener nofollow ugc" class="ul-soft text-moss">${u}</a>`);
}
export function renderBody(text) {
  return String(text || "").replace(/\r\n?/g, "\n").split(/\n{2,}/).map((b) => {
    const lines = b.split("\n").filter((l, i, a) => l.trim() || (i > 0 && i < a.length - 1));
    if (!lines.length) return "";
    let out = "";
    if (/^##\s+/.test(lines[0])) out += `<h2>${inline(lines.shift().replace(/^##\s+/, ""))}</h2>`;
    if (lines.length) out += `<p>${lines.map(inline).join("<br>")}</p>`;
    return out;
  }).join("\n");
}
export const plain = (text, n = 90) => {
  const t = String(text || "").replace(/^##\s+/gm, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n) + "…" : t;
};
export const ymd = (iso) => { const d = new Date(new Date(iso).getTime() + 9 * 3600_000); return [d.getUTCFullYear(), String(d.getUTCMonth() + 1).padStart(2, "0"), String(d.getUTCDate()).padStart(2, "0")]; };
