# letoa-site
## スタイル（Tailwind）

各ページは `assets/tailwind.css`（ビルド済み）を読み込みます。CDN版の Tailwind は使いません。
ページを追加したり、新しい Tailwind のクラスを使ったりしたら、リポジトリ直下で作り直してください。

```
npx tailwindcss@3.4.17 -i assets/tailwind.src.css -o assets/tailwind.css --minify
```

新しいページの `<head>` では、ページ独自の `<style>` のあとに
`<link rel="stylesheet" href="/assets/tailwind.css" />` を置きます（既存ページと同じ順番）。

## アイコン（Font Awesome）

`assets/fontawesome.min.css` と `assets/fonts/` は、Font Awesome 6.5.1 からサイトで使っている19個のアイコンだけを取り出したものです。
新しいアイコン（`fa-xxx`）を使うときは、この2つを作り直す必要があります（使っていないアイコンは表示されません）。

## 見られた数（アクセスの数え方）

各ページの `</body>` の前に `<script src="/assets/count.js" defer></script>` を置いています。新しいページや記事にも、同じ1行を入れてください。
数えるのは「見たページ・来る前のサイトの名前・押したボタンの種類（ホットペッパー・LINE など）」だけで、クッキーや IP アドレスは使いません。
受け取るのは `netlify/functions/stats-hit.mjs`（保存先は Netlify Blobs の「letoa-stats」）、数を見るページは `/stats/`（合言葉は Netlify の環境変数 `STATS_PASSCODE`）。
配るリンク（Googleマップ・メール・Instagram など）には、最後に `?from=印` を付けると、入口ごとに数えられます（印は英小文字・数字・ハイフンで16文字まで。例：`?from=gbp`、`?from=mail`、`?from=insta`）。印は読んだあと、見ている人の URL からは消えます。
