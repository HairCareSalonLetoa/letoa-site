// 数を見る（/stats/ のページから、合言葉といっしょに呼ばれる）
import { store, report, checkPass, json, LIMIT } from "../lib/stats.mjs";

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "POST だけです" }, 405);
  const text = await req.text();
  if (text.length > LIMIT.body) return json({ error: "長すぎます" }, 400);
  let body; try { body = JSON.parse(text); } catch { return json({ error: "読めませんでした" }, 400); }
  const s = await store();
  const bad = await checkPass(s, body?.pass, context?.ip || "");
  if (bad) return json({ error: bad.error }, bad.status);
  return json(await report(s, body?.days));
};

export const config = { path: "/api/stats" };
