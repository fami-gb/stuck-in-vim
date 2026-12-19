# stuck in vim — vimmer のためのゲーム

vim のモーションで `*` を全部集める 2D パズル。依存なしの静的ファイルを Cloudflare Workers (static assets) で配信する。

- `public/` ゲーム本体 (index.html / main.js / engine.js / levels.js)
- `test.mjs` モーションの単体チェックと、各ステージの par（最短打鍵数）が levels.js と一致するかの確認。ステージを編集したら `npm test` で par を合わせる。

## デプロイ
公開先: https://stuck-in-vim.2424013.xyz

1. `npm i && npx wrangler login`（または `CLOUDFLARE_API_TOKEN` を設定）
2. `npm run deploy`
