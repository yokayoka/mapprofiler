# Contract: ビルド・デプロイ・誤公開検査

## npm scripts

| コマンド | 内容 | 必要な秘密情報 |
|---|---|---|
| `npm run dev` | 公開版の開発サーバー | なし |
| `npm run dev:research` | 研究版の開発サーバー(`vite --mode research`) | `.env.research.local`、`restricted.config.local.json` |
| `npm run build` | 公開版を `dist/` にビルド(既存と同じ) | なし |
| `npm run build:research` | 研究版を `dist/research/` にビルド(`vite build --mode research --outDir dist/research`) | 同上、またはCIの環境変数 |
| `npm run build:all` | `build` → `build:research` → `check:leak` | 同上 |
| `npm run check:leak` | `node scripts/check-restricted-leak.mjs dist` | (任意)秘密由来の禁止語の取得に使用 |

`build` は `outDir` を空にしてから出力するため、必ず `build` → `build:research` の順で実行する
(`build:research` は `emptyOutDir: false` とする)。

## 環境変数(研究版ビルド・検査)

`VITE_` 接頭辞を付けないこと(付けるとクライアントバンドルに埋め込まれる)。

| 変数 | 用途 | ローカル | CI |
|---|---|---|---|
| `VITE_EDITION` | `research` で研究版 | `.env.research`(コミット対象。値は `research` のみ) | 同左 |
| `RESEARCH_PASSWORD` | 暗号化パスワード | `.env.research.local` | Secret `RESEARCH_PASSWORD` |
| `RESTRICTED_CONFIG_JSON` | 研究限定データ設定(JSON文字列) | 未設定可 | Secret `RESTRICTED_CONFIG_JSON` |
| `RESTRICTED_CONFIG_PATH` | 同JSONファイルのパス | 既定 `restricted.config.local.json` | 未使用 |

優先順位: `RESTRICTED_CONFIG_JSON` → `RESTRICTED_CONFIG_PATH` のファイル。どちらも無い、または
`RESEARCH_PASSWORD` が空の場合、研究版のビルド・開発サーバー起動はエラーで停止する。

## 誤公開検査 `scripts/check-restricted-leak.mjs`

- 引数: 検査対象ディレクトリ(既定 `dist`)。配下の全ファイルを UTF-8 テキストとして読み、部分一致で検索する。
- 禁止語:
  - 固定: `afstdem`, `csmap-afstorm`
  - 環境変数 `RESTRICTED_CONFIG_JSON`(無ければ `RESTRICTED_CONFIG_PATH` のファイル)がある場合: 含まれる全URL、
    および各URLのパス中の32桁16進プレフィックス
  - 環境変数 `RESEARCH_PASSWORD` がある場合: その値
- 出力: 違反ごとに `LEAK: <ファイルパス>: <禁止語の種類>` を表示(秘密そのものは表示しない)。
- 終了コード: 違反なし 0 / 違反あり 1 / 対象ディレクトリなし 2。

## GitHub Actions(`.github/workflows/deploy.yml`)

```text
checkout → setup-node → npm ci → npm run test
→ npm run build                       (公開版 → dist/)
→ npm run build:research              (env: RESEARCH_PASSWORD, RESTRICTED_CONFIG_JSON ← secrets)
→ npm run check:leak                  (同じ env)
→ upload-pages-artifact(dist) → deploy-pages
```

- Secrets 未設定時は `build:research` が失敗し、デプロイされない。
- 成果物の配置: 公開版 `https://yokayoka.github.io/mapprofiler/`、研究版 `https://yokayoka.github.io/mapprofiler/research/`。
