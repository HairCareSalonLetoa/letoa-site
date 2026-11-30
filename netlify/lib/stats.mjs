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
const FROM = /^[a-z0-9-]{1,16}$/;      // 入口の印（?from=gbp など）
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

const cleanFrom = (f) => { f = String(f || "").toLowerCase(); return FROM.test(f) ? f : ""; };

function cleanHost(h) {
  h = String(h || "").toLowerCase().replace(/^www\./, "");
  return HOST.test(h) && h !== SITE ? h : "-";
}

// 1回ぶんを、小さな印として置く（中身は空。名前に「種類・ページ・来た先・押したボタン」を入れる）
// 入口の印があれば、来た先の代わりに「@印」を置く。ボタンのときは4つ目に印を置く
export async function record(s, b) {
  if (!b || typeof b !== "object") return false;
  const p = cleanPath(b.p);
  let key;
  const f = cleanFrom(b.f);
  if (b.t === "v") key = `v~${p}~${f ? "@" + f : cleanHost(b.r)}~${b.n ? 1 : 0}`;
  else if (b.t === "c" && CLICKS.includes(b.k)) key = `c~${p}~${b.k}~${f || 0}`;
  else return false;
  await s.set(`e/${day()}/${key}~${Date.now().toString(36)}${crypto.randomBytes(3).toString("hex")}`, "1");
  return true;
}

const add = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

async function daySum(s, d, freeze) {
  const SUM = "s2/" + d;      // s2：「どこから来たか」を訪問ごとに数える形（11/30〜）。古い s/ のまとめは使わない
  if (freeze) { const got = await s.get(SUM, { type: "json" }); if (got) return got; }
  const prefix = `e/${d}/`;
  const { blobs } = await s.list({ prefix });
  const sum = { v: {}, s: 0, r: {}, c: {}, cf: {} };
  for (const { key } of blobs) {
    const [t, p, x, n] = key.slice(prefix.length).split("~");
    if (t === "v") { add(sum.v, p); if (n === "1") { sum.s++; add(sum.r, x); } }      // 来た先は、訪問の最初の1ページだけ数える
    else if (t === "c") {
      sum.c[x] = sum.c[x] || {}; add(sum.c[x], p);
      if (n && n !== "0") { sum.cf[n] = sum.cf[n] || {}; add(sum.cf[n], x); }      // 入口の印ごとの、押されたボタン
    }
  }
  if (freeze) await s.setJSON(SUM, sum);      // 2日より前の日は、まとめを1回作ったら、それを使う
  return sum;
}

export async function report(s, days) {
  days = Math.min(Math.max(parseInt(days, 10) || 30, 1), LIMIT.maxDays);
  const list = [];
  for (let i = days - 1; i >= 0; i--) list.push({ d: day(Date.now() - i * 86400_000), freeze: i >= 2 });
  const sums = [];
  for (let i = 0; i < list.length; i += 10) sums.push(...(await Promise.all(list.slice(i, i + 10).map((x) => daySum(s, x.d, x.freeze)))));
  const out = { days, daily: [], pages: {}, refs: {}, clicks: {}, clickPages: {}, fromClicks: {}, views: 0, visits: 0, first: null };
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
    for (const [f, kinds] of Object.entries(sum.cf || {})) {
      out.fromClicks[f] = out.fromClicks[f] || {};
      for (const [k, n] of Object.entries(kinds)) add(out.fromClicks[f], k, n);
    }
  });
  out.monthly = await monthly(s);
  return out;
}

// 月ごとの合計（数え始めた月からずっと）。90日の上限は受けない。
// 固めた日ごとのまとめ（s2/{日付}。11/30 より前は s/{日付}）を月単位で読むので、生の印は数え直さない。
// まとめがまだ無い古い日は daySum がその場で作り、今月ぶんは今日・昨日も含めて合算する。
export async function monthly(s) {
  const todayD = day();
  const blobs = [...(await s.list({ prefix: "s/" })).blobs, ...(await s.list({ prefix: "s2/" })).blobs];
  const frozen = blobs.map((b) => b.key.replace(/^s2?\//, "")).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  // いちばん古い日を探す。まとめのある日より前（まとめが無いときは今日より前）は、
  // 生の印が残っている日がないか、少しだけさかのぼって確かめる
  let first = frozen.length ? frozen[0] : null;
  const cursor = Date.parse(first || todayD);
  let empty = 0;
  for (let back = 1; back <= 62 && empty <= 31; back++) {
    const d = day(cursor - back * 86400_000);
    const ev = await s.list({ prefix: `e/${d}/` });
    if (ev.blobs.length) { first = d; empty = 0; } else empty++;
  }
  if (!first) return [];
  const dates = [];
  for (let t = Date.parse(first); dates.length <= 4000; t += 86400_000) {
    const d = day(t);
    dates.push(d);
    if (d === todayD) break;
  }
  if (dates[dates.length - 1] !== todayD) return [];
  const sums = [];
  for (let i = 0; i < dates.length; i += 10) {
    const chunk = dates.slice(i, i + 10);
    sums.push(...(await Promise.all(chunk.map((d) => daySum(s, d, (Date.parse(todayD) - Date.parse(d)) / 86400_000 >= 2)))));
  }
  const byMonth = {};
  dates.forEach((d, i) => {
    const sum = sums[i], m = d.slice(0, 7);
    const e = byMonth[m] || (byMonth[m] = { m, v: 0, s: 0, clicks: 0, c: {} });
    e.v += Object.values(sum.v).reduce((a, b) => a + b, 0);
    e.s += sum.s;
    for (const [k, pages] of Object.entries(sum.c)) for (const n of Object.values(pages)) { e.clicks += n; add(e.c, k, n); }
  });
  return Object.values(byMonth).filter((e) => e.v || e.s || e.clicks).sort((a, b) => (a.m < b.m ? 1 : -1));      // 数がゼロの月は出さない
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
