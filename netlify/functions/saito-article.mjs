// 斎藤さんのブログの記事ページ（/stylist/saito/blog/<記事の id>/）。記事ごとに URL ができ、LINE などで送るとタイトルと写真が出る
import { store, readPosts, esc, renderBody, plain, ymd, POST_ID } from "../lib/saito.mjs";

const HPB_IMG = "https://imgbp.hotp.jp/CSP/IMG_SRC/32/92/B253073292/B253073292.jpg?impolicy=HPB_policy_default&w=1200&h=900";
const html = (body, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });

function page({ title, desc, url, image, type = "article", main }) {
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<meta name="robots" content="noindex, nofollow" />
<link rel="canonical" href="${esc(url)}" />
<meta property="og:url" content="${esc(url)}" />
<meta property="og:type" content="${type}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:locale" content="ja_JP" />
<meta property="og:site_name" content="HairCare Salon Letoa" />
<meta property="og:image" content="${esc(image)}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Zen+Old+Mincho:wght@400;500;600&family=Zen+Kaku+Gothic+New:wght@300;400;500&family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300;1,400&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="/assets/fontawesome.min.css" />
<style>
  html { scroll-behavior: smooth; }
  body { background:#fbfaf6; color:#33352f; -webkit-font-smoothing:antialiased; }
  ::selection { background:#d9d8c6; color:#33352f; }
  @media (prefers-reduced-motion: reduce){ html{scroll-behavior:auto;} }
</style>
<link rel="stylesheet" href="/assets/tailwind.css" />
<link rel="stylesheet" href="/stylist/saito/saito.css" />
</head>
<body class="font-gothic font-light">
<header class="sticky top-0 z-50 bg-rice/95 backdrop-blur border-b border-line">
  <div class="mx-auto max-w-3xl px-6 md:px-8 flex items-center justify-between h-16">
    <a href="/" class="leading-none">
      <span class="font-corm text-2xl tracking-wide italic">Letoa</span>
      <span class="block text-[9px] tracking-widejp mt-1 text-clay">HAIR CARE SALON</span>
    </a>
    <a href="/stylist/saito/blog/" class="inline-flex items-center gap-2 text-[11px] tracking-[0.1em] text-ink border border-ink/25 rounded-full px-4 py-2 hover:bg-ink hover:text-rice transition-colors duration-500">ブログ一覧 <i class="fa-solid fa-arrow-right text-xs"></i></a>
  </div>
</header>
${main}
<footer class="bg-rice text-sumi px-6 md:px-8 pt-14 pb-12 border-t border-line mt-16">
  <div class="mx-auto max-w-3xl">
    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6 pb-8 border-b border-line">
      <div>
        <p class="font-corm italic text-3xl text-ink">Letoa</p>
        <p class="text-[10px] tracking-widejp text-clay mt-1.5">HAIR CARE SALON ・ NIIGATA</p>
        <p class="text-sm mt-4 leading-relaxed">楽に、綺麗に、心地よく。<br>あなたが心地よくいられる髪を。</p>
      </div>
      <div class="flex items-center gap-3">
        <a href="https://lin.ee/VLplohg" target="_blank" rel="noopener" class="grid place-items-center w-10 h-10 rounded-full text-white" style="background:#06C755" aria-label="LINE"><i class="fa-brands fa-line"></i></a>
        <a href="https://www.instagram.com/bobojisan14" target="_blank" rel="noopener" class="grid place-items-center w-10 h-10 rounded-full border border-ink/20 text-ink hover:bg-ink hover:text-rice transition-colors" aria-label="Instagram"><i class="fa-brands fa-instagram"></i></a>
        <a href="https://beauty.hotpepper.jp/slnH000767756/" target="_blank" rel="noopener" class="grid place-items-center w-10 h-10 rounded-full border border-ink/20 text-ink hover:bg-ink hover:text-rice transition-colors" aria-label="Hot Pepper Beauty"><i class="fa-regular fa-calendar-check"></i></a>
      </div>
    </div>
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-6 text-xs text-clay tracking-[0.08em]">
      <p>新潟県新潟市中央区上近江4丁目12-20 DEKKY401 1F ／ 10:00–19:00 ／ 定休 水曜</p>
      <p>© 2025 HairCare Salon Letoa</p>
    </div>
  </div>
</footer>
<script src="/stylist/saito/saito.js" defer></script>
<script src="/assets/count.js" defer></script>
</body>
</html>`;
}

const img = (k) => "/api/saito/img/" + encodeURIComponent(k);

export default async (req) => {
  const u = new URL(req.url), origin = u.origin;
  const id = (u.pathname.match(/^\/stylist\/saito\/blog\/([^/]+)\/?$/) || [])[1] || "";
  const list = POST_ID.test(id) ? await readPosts(await store()) : [];
  const i = list.findIndex((p) => p.id === id), p = list[i];
  if (!p) {
    return html(page({ title: "記事が見つかりません｜HairCare Salon Letoa", desc: "", url: origin + u.pathname, image: HPB_IMG, type: "website",
      main: `<main class="mx-auto max-w-3xl px-6 md:px-8 py-24 text-center"><p class="font-mincho text-xl text-ink mb-6">この記事は見つかりませんでした</p><p class="text-sm text-sumi mb-10">消されたか、URLがちがうかもしれません。</p><a href="/stylist/saito/blog/" class="inline-flex items-center gap-2 text-sm text-clay hover:text-ink"><i class="fa-solid fa-arrow-left text-xs"></i> ブログ一覧へ</a></main>` }), 404);
  }
  const [y, m, d] = ymd(p.at), url = `${origin}/stylist/saito/blog/${p.id}/`;
  const newer = list[i - 1], older = list[i + 1];
  const imgs = p.imgs || [], cover = imgs[0], rest = imgs.slice(1);
  const nav = (q, label, icon, right) => q ? `<a href="/stylist/saito/blog/${q.id}/" class="block bg-cloud border border-line rounded-sm px-5 py-4 hover:border-haze transition-colors ${right ? "text-right" : ""}"><span class="block text-[11px] text-clay tracking-[0.08em] mb-1">${label}</span><span class="text-sm text-sumi leading-[1.7]">${right ? "" : `<i class="fa-solid fa-arrow-left text-[11px] text-moss mr-2"></i>`}${esc(q.title)}${right ? `<i class="fa-solid fa-arrow-right text-[11px] text-moss" style="margin-left:.5rem"></i>` : ""}</span></a>` : "<span></span>";
  const main = `
<div class="mx-auto max-w-3xl px-6 md:px-8 pt-7">
  <p class="text-[11px] tracking-[0.06em] text-clay leading-relaxed">
    <a href="/stylist/saito/" class="ul-soft">斎藤 大貴</a> <span class="text-haze mx-1.5">›</span>
    <a href="/stylist/saito/blog/" class="ul-soft">ブログ</a> <span class="text-haze mx-1.5">›</span>
    <span class="text-sumi">${esc(p.title)}</span>
  </p>
</div>
<article id="saito-article" data-id="${esc(p.id)}" class="mx-auto max-w-3xl px-6 md:px-8 pt-8">
  <div class="flex items-center gap-3 mb-5">
    <span class="text-[10px] tracking-widejp text-moss border border-haze rounded-full px-3 py-1">${esc(p.category || "日々のこと")}</span>
    <time datetime="${y}-${m}-${d}" class="text-[11px] tracking-[0.08em] text-clay">${y}.${m}.${d}</time>
    ${p.updated ? `<span class="text-[11px] text-clay">（更新 ${ymd(p.updated).join(".")}）</span>` : ""}
    <span class="saito-owner"></span>
  </div>
  <h1 class="font-mincho text-[27px] md:text-[38px] leading-[1.45] text-ink mb-8">${esc(p.title)}</h1>
  ${cover ? `<figure class="overflow-hidden rounded-sm mb-10"><img src="${img(cover)}" alt="${esc(p.title)}" class="w-full object-cover saito-cover" /></figure>` : ""}
  <div class="article-body saito-body text-[15px] md:text-base text-sumi">
${renderBody(p.text)}
  </div>
  ${rest.length ? `<div class="saito-gallery">${rest.map((k, n) => `<a href="${img(k)}" target="_blank" rel="noopener"><img src="${img(k)}" alt="${esc(p.title)}の写真 ${n + 2}" loading="lazy" decoding="async" /></a>`).join("")}</div>` : ""}
  <div class="saito-share">
    <a href="https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}" target="_blank" rel="noopener" class="saito-share-line"><i class="fa-brands fa-line"></i> LINEで送る</a>
    <button type="button" class="saito-share-copy" data-url="${esc(url)}"><i class="fa-solid fa-check" hidden></i> <span>リンクをコピー</span></button>
  </div>
</article>
<section class="mx-auto max-w-3xl px-6 md:px-8 mt-12">
  <div class="saito-author">
    <div>
      <p class="text-[11px] tracking-widejp text-clay mb-2">この記事を書いた人</p>
      <p class="font-mincho text-lg text-ink">斎藤 大貴 <span class="name-en text-sm text-clay ml-1">Saito Hiroki</span></p>
      <p class="text-xs text-clay tracking-[0.08em] mt-1">スタイリスト ／ 2027年4月から HairCare Salon Letoa で担当します</p>
    </div>
    <a href="/stylist/saito/" class="inline-flex items-center gap-2 text-xs tracking-[0.1em] text-clay hover:text-ink transition-colors">プロフィール <i class="fa-solid fa-arrow-right text-[10px]"></i></a>
  </div>
</section>
<nav class="mx-auto max-w-3xl px-6 md:px-8 mt-10 saito-prevnext" aria-label="前後の記事">
  ${nav(older, "前の記事", "", false)}
  ${nav(newer, "次の記事", "", true)}
</nav>
<div class="mx-auto max-w-3xl px-6 md:px-8 mt-12 text-center">
  <a href="/stylist/saito/blog/" class="inline-flex items-center gap-2 text-sm tracking-[0.1em] text-clay hover:text-ink transition-colors"><i class="fa-solid fa-arrow-left text-xs"></i> ブログ一覧へ</a>
</div>`;
  return html(page({ title: `${p.title}｜斎藤 大貴のブログ｜HairCare Salon Letoa`, desc: plain(p.text, 110), url, image: cover ? origin + img(cover) : HPB_IMG, main }));
};

export const config = { path: "/stylist/saito/blog/*", preferStatic: true };
