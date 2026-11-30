// 齊藤さんの投稿の写真を返す
import { store, IMG_KEY } from "../lib/saito.mjs";

export default async (req) => {
  const key = decodeURIComponent(new URL(req.url).pathname.replace(/^\/api\/saito\/img\//, ""));
  if (!IMG_KEY.test(key)) return new Response("not found", { status: 404 });
  const s = await store();
  const r = await s.getWithMetadata("img/" + key, { type: "arrayBuffer" });
  if (!r || !r.data) return new Response("not found", { status: 404 });
  return new Response(r.data, {
    headers: { "content-type": (r.metadata && r.metadata.type) || "image/jpeg", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
};

export const config = { path: "/api/saito/img/*" };
