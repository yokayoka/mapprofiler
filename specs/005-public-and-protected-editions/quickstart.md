# Quickstart: 2時期公開版とパスワード保護付き3時期版

**Feature**: 005-public-and-protected-editions

この文書は、動作確認の手順と運用者向けの手順書(FR-014)を兼ねる。秘密情報(パスワード、研究限定データの
URLプレフィックス)はこの文書・リポジトリに書かないこと。以下の `<PREFIX>` は運用者の手元でだけ扱う。

---

## A. ローカルでの確認

### A-1. 公開版(2時期)

```bash
npm run dev
```

- 断面図の系列・凡例・データセット一覧が「地震前」「地震後・豪雨前」の2つだけ(US1-1)。
- 背景地図に「豪雨後CS立体図(1mDEM)」がなく、「豪雨後オルソ」はある(US1-3)。

### A-2. 研究版(3時期)の準備

1. `restricted.config.local.json` をリポジトリ直下に作成(形式: [contracts/restricted-config.md](./contracts/restricted-config.md))。
2. `.env.research.local` を作成:
   ```text
   RESEARCH_PASSWORD=<パスワード>
   ```
3. 両ファイルが git に追跡されないことを確認: `git status --short` に表示されないこと。

```bash
npm run dev:research
```

- パスワード入力画面だけが表示される(US2-1)。誤パスワードでエラー、正しいパスワードで3時期の断面図と
  豪雨後CS立体図が使える(US2-2, US2-3)。
- 同じタブで再読み込み → 再入力不要。タブを閉じて開き直す → 再入力(US2-4)。

### A-3. 両版のビルドと誤公開検査

```bash
npm run test
npm run build:all          # 公開版 → 研究版 → check:leak
npm run preview            # http://localhost:4173/ と http://localhost:4173/research/
```

- `check:leak` が `OK` で終了する(SC-003)。
- 検査が機能することの確認: `restricted.config.local.json` の豪雨後DEMを一時的に `src/config/datasets.ts` に
  貼り付けて `npm run build:all` → `LEAK:` が表示され終了コード1になる。確認後は必ず元に戻す
  (事前にファイルをコピーしておき、それで戻す。`git checkout` は他の未コミットの変更まで消すので使わない)。

---

## B. 初回の切替手順(運用)

前提: `gcloud` でプロジェクト `mapprofiler-noto` のオーナー権限でログイン済み。
**順序を守ること**(公開サイトの断絶と、旧URLの取り残しを防ぐ。research.md R3)。

### B-1. ランダムプレフィックスを作り、研究限定データをコピーする

```bash
PREFIX=$(openssl rand -hex 16)      # 32桁16進。手元のパスワードマネージャー等に控える
B=gs://mapprofiler-noto-dem
gcloud storage cp "$B/afstdem_noto_north_1m.tif" "$B/$PREFIX/afstdem_noto_north_1m.tif"
gcloud storage cp -r "$B/tiles/csmap-afstorm-1m" "$B/$PREFIX/tiles/"
```

確認: `curl -sI https://storage.googleapis.com/mapprofiler-noto-dem/$PREFIX/afstdem_noto_north_1m.tif` が 200。

### B-2. 研究限定データ設定とSecretsを用意する

1. `restricted.config.local.json` の URL を `$PREFIX` 入りのものにする。
2. GitHub リポジトリ Settings → Secrets and variables → Actions に登録:
   - `RESEARCH_PASSWORD`: ランダム生成の20文字以上、または無作為に選んだ5語以上のパスフレーズ
     (`restricted.enc.json` は誰でも取得でき、オフラインで総当たりされうるため。research.md R2)
   - `RESTRICTED_CONFIG_JSON`: `restricted.config.local.json` の内容そのもの

### B-3. デプロイして確認する

`main` へマージ → Actions が成功することを確認し、以下を確認する。

- `https://yokayoka.github.io/mapprofiler/` が2時期(A-1と同じ観点)。
- `https://yokayoka.github.io/mapprofiler/research/` がパスワード入力画面 → 3時期(A-2と同じ観点)。
- 隆起補正、地形変化量、地質構造(Φ・μ)、KML/Shapefile、地図PNG、断面図PNG、線の色・太さ、フォントサイズ、
  言語切替が両版で動く(SC-007)。

### B-4. 旧オブジェクトと町野地区版を削除する

> 取り消せない操作。B-3 の確認後に実施する。町野地区版は手元 `dem/cog/` に同一ファイルがあることを事前に確認する。

```bash
gcloud storage rm "$B/afstdem_noto_north_1m.tif"
gcloud storage rm -r "$B/tiles/csmap-afstorm-1m"
gcloud storage rm "$B/bfdem_machino.tif" "$B/afdem_machino.tif" "$B/afstdem_machino.tif"
```

### B-5. ファイル一覧の公開を止める

```bash
gcloud storage buckets add-iam-policy-binding $B --member=allUsers --role=roles/storage.legacyObjectReader
gcloud storage buckets remove-iam-policy-binding $B --member=allUsers --role=roles/storage.objectViewer
```

(先に追加してから削除するので、地震前・地震後DEMの取得が途切れない。)

### B-6. 最終確認(SC-004)

キャッシュの影響を避けるため、B-4 から1時間以上経ってから行う。

```bash
S=https://storage.googleapis.com/mapprofiler-noto-dem
curl -s -o /dev/null -w "%{http_code} list\n"      "https://storage.googleapis.com/storage/v1/b/mapprofiler-noto-dem/o"  # 401/403
curl -s -o /dev/null -w "%{http_code} old-rain\n"  "$S/afstdem_noto_north_1m.tif"                                        # 403/404
curl -s -o /dev/null -w "%{http_code} machino\n"   "$S/afstdem_machino.tif"                                               # 403/404
curl -s -o /dev/null -w "%{http_code} pre-eq\n" -r 0-99 "$S/bfdem_noto_north_1m.tif"                                      # 206
curl -s -o /dev/null -w "%{http_code} post-eq\n" -r 0-99 "$S/afdem_noto_north_1m.tif"                                     # 206
```

---

## C. パスワードの変更・共同研究者の利用打ち切り(US4)

- **パスワードだけ変える**(漏えいの疑いが低い場合): Secret `RESEARCH_PASSWORD` を更新 → Actions で
  `workflow_dispatch` から再デプロイ。旧パスワードで入れないことを確認。
- **URLも変える**(打ち切り・漏えい時): B-1 と同様に新しい `PREFIX` へコピー → `RESTRICTED_CONFIG_JSON` と
  `RESEARCH_PASSWORD` を更新 → 再デプロイ → 確認 → 旧 `PREFIX` 配下を `gcloud storage rm -r` で削除。
  旧パスワードで以前取り出したURLが使えなくなる。

## D. 配布元の了承後に3時期を一般公開する(US5)

1. `restricted.config.local.json` の `demDatasets` / `tileLayers` の各要素を `src/config/datasets.ts` の
   `demDatasets` / `tileLayers` に移す(ランダムプレフィックスのないURLへ戻す場合は、データも移動する)。
2. `scripts/check-restricted-leak.mjs` の固定禁止語から `afstdem`・`csmap-afstorm` を外す。
3. 研究版が不要になれば、ワークフローから `build:research` を外し、Secrets を削除する。
4. README の版構成の説明を更新し、デプロイ・確認する。
