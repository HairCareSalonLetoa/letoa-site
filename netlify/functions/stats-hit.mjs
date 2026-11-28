// ページが見られた・ボタンが押された、を1つ数える（assets/count.js から送られてくる）
import { store, record, isBot, okOrigin, LIMIT } from "../lib/stats.mjs";

const recent = new Map();      // 1分に送れる回数の見張り（この関数が動いている間だけ覚える。保存はしない）
const done = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });

export default async (req, context) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  if (isBot(req.headers.get("user-agent")) || !okOrigin(req.headers.get("origin"))) return done();
  const who = context?.ip || "", now = Date.now();
  const ts = (recent.get(who) || []).filter((t) => now - t < 60_000);
  if (ts.length >= LIMIT.perMin) return done();
  ts.push(now); recent.set(who, ts);
  if (recent.size > 5000) recent.clear();
  const text = await req.text();
  if (text.length > LIMIT.body) return done();
  let body; try { body = JSON.parse(text); } catch { return done(); }
  try { await record(await store(), body); } catch (e) { console.error("stats-hit", e?.message); }
  return done();
};

export const config = { path: "/api/hit" };
