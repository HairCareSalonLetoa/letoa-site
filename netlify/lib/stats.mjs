// ホームページの「見られた数」を数える共通部分（Netlify Functions から読む）
// 数えるもの: どのページが見られたか・どこから来たか（来る前のサイトの名前だけ）・どのボタンが押されたか。
// IPアドレス・端末の番号・クッキーは使わないし、保存もしない。
// 保存先: Netlify Blobs の「letoa-stats」。数を見る合言葉: 環境変数 STATS_PASSCODE（コードには書かない）
import crypto from "node:crypto";

export const LIMIT = { fails: 10, failWindowMs: 15 * 60_000, maxDays: 90, perMin: 60, body: 600 };
export const CLICKS = ["hpb", "line", "instagram", "base", "tel", "map", "mail", "out"];
export const SITE = "hair-care-salon-letoa.hair";
const PATH = /^\/[A-Za-z0-9_\-./]{0,120}$/;
const HOST = /^[a-z0-9][a-z0-9.-]{0,79}$/;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|node-fetch|go-http/i;

export async function store() {
  if (globalThis.__STATS_STORE__) return globalThis.__STATS_STORE__;      // PC の中で試すときだけ
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: "letoa-stats", consistency: "strong" });
}

export const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });

const env = (k) => globalThis.Netlify?.env?.get?.(k) ?? process.env[k];
const hash = (s) => crypto.createHash("sha256").update(String(s)).digest();
const norm = (s) => String(s || "").normalize("NFKC").trim();
export const isBot = (ua) => !ua || BOT.test(ua);
// 日本の日付（YYYY-MM-DD）
export const day = (ms = Date.now()) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);

// よそのサイトから送られてきても数えない（ブラウザが Origin を付けてきたときだけ見る）
export function okOrigin(origin) {
  if (!origin) return true;
  try {
    const h = new URL(origin).hostname;
    return h === SITE || h.endsWith(".netlify.app") || h === "127.0.0.1" || h === "localhost";
  } catch { return false; }
}

export function cleanPath(p) {
  p = String(p || "").split(/[?#]/)[0];
  if (!PATH.test(p) || p.includes("..")) return "/other";
  if (p.endsWith("/index.html")) p = p.slice(0, -10);
  if (!p.endsWith("/") && !/\.[a-z0-9]+$/i.test(p)) p += "/";      // /blog と /blog/ を同じに数える
  return p;
}

function cleanHost(h) {
  h = String(h || "").toLowerCase().replace(/^www\./, "");
  return HOST.test(h) && h !== SITE ? h : "-";
}

// 1回ぶんを、小さな印として置く（中身は空。名前に「種類・ページ・来た先・押したボタン」を入れる）
export async function record(s, b) {
  if (!b || typeof b !== "object") return false;
  const p = cleanPath(b.p);
  let key;
  if (b.t === "v") key = `v~${p}~${cleanHost(b.r)}~${b.n ? 1 : 0}`;
  else if (b.t === "c" && CLICKS.includes(b.k)) key = `c~${p}~${b.k}~0`;
  else return false;
  await s.set(`e/${day()}/${key}~${Date.now().toString(36)}${crypto.randomBytes(3).toString("hex")}`, "1");
  return true;
}

const add = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

async function daySum(s, d, freeze) {
  if (freeze) { const got = await s.get("s/" + d, { type: "json" }); if (got) return got; }
  const prefix = `e/${d}/`;
  const { blobs } = await s.list({ prefix });
  const sum = { v: {}, s: 0, r: {}, c: {} };
  for (const { key } of blobs) {
    const [t, p, x, n] = key.slice(prefix.length).split("~");
    if (t === "v") { add(sum.v, p); add(sum.r, x); if (n === "1") sum.s++; }
    else if (t === "c") { sum.c[x] = sum.c[x] || {}; add(sum.c[x], p); }
  }
  if (freeze) await s.setJSON("s/" + d, sum);      // 2日より前の日は、まとめを1回作ったら、それを使う
  return sum;
}

export async function report(s, days) {
  days = Math.min(Math.max(parseInt(days, 10) || 30, 1), LIMIT.maxDays);
  const list = [];
  for (let i = days - 1; i >= 0; i--) list.push({ d: day(Date.now() - i * 86400_000), freeze: i >= 2 });
  const sums = [];
  for (let i = 0; i < list.length; i += 10) sums.push(...(await Promise.all(list.slice(i, i + 10).map((x) => daySum(s, x.d, x.freeze)))));
  const out = { days, daily: [], pages: {}, refs: {}, clicks: {}, clickPages: {}, views: 0, visits: 0, first: null };
  sums.forEach((sum, i) => {
    const v = Object.values(sum.v).reduce((a, b) => a + b, 0);
    out.daily.push({ d: list[i].d, v, s: sum.s });
    out.views += v; out.visits += sum.s;
    if (v && !out.first) out.first = list[i].d;
    for (const [p, n] of Object.entries(sum.v)) add(out.pages, p, n);
    for (const [h, n] of Object.entries(sum.r)) add(out.refs, h, n);
    for (const [k, pages] of Object.entries(sum.c)) {
      out.clickPages[k] = out.clickPages[k] || {};
      for (const [p, n] of Object.entries(pages)) { add(out.clicks, k, n); add(out.clickPages[k], p, n); }
    }
  });
  return out;
}

// 数を見る合言葉。まちがいは「つないできた人ごと」に数える（数えるのはこの関数の中だけで、IPは名前を変えて置く）
export async function checkPass(s, pass, who = "") {
  const secret = norm(env("STATS_PASSCODE"));
  pass = norm(pass);
  if (secret.length < 6) return { status: 503, error: "まだ準備中です（合言葉が設定されていません）" };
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
