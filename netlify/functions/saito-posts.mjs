// 齊藤さんのブログ: GET で一覧（だれでも）、POST で 写真を送る・書く・直す・消す（合言葉が要る）
import { store, json, checkPass, readPosts, uploadImage, savePost, deletePost, CATS } from "../lib/saito.mjs";

export default async (req, context) => {
  const s = await store();
  if (req.method === "GET") return json({ posts: await readPosts(s), cats: CATS });
  if (req.method !== "POST") return json({ error: "使えない呼び方です" }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: "送られた中身が読めませんでした" }, 400); }
  const who = (context && context.ip) || req.headers.get("x-nf-client-connection-ip") || "";
  const bad = await checkPass(s, body && body.pass, who);
  if (bad) return json({ error: bad.error }, bad.status);
  switch (body.action) {
    case "check": return json({ ok: true });
    case "upload": return uploadImage(s, body.image);
    case "delete": return deletePost(s, String(body.id || ""));
    case "save": return savePost(s, body);
    default: return json({ error: "使えない呼び方です" }, 400);
  }
};

export const config = { path: "/api/saito/posts" };
