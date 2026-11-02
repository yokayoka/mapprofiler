# Research: 2時期公開版とパスワード保護付き3時期版の分離

**Feature**: 005-public-and-protected-editions | **Date**: 2026-10-11

## 調査時点の現状(2026-10-11 確認)

- 公開サイト `https://yokayoka.github.io/mapprofiler/` は3時期構成。`src/config/datasets.ts` に豪雨後DEM
  (`afstdem_noto_north_1m.tif`)と豪雨後CS立体図タイル(`tiles/csmap-afstorm-1m/...`)のURLが平文で記載。
- バケット `gs://mapprofiler-noto-dem`(ASIA-NORTHEAST1、uniform bucket-level access 有効)のIAMに
  `allUsers: roles/storage.objectViewer` が付与されている。このロールは `storage.objects.get` に加えて
  `storage.objects.list` を含むため、`https://storage.googleapis.com/storage/v1/b/mapprofiler-noto-dem/o`
  で全オブジェクト名が認証なしで列挙できる(実際に列挙できることを確認)。
- 同バケットに未使用の町野地区版 `bfdem_machino.tif` / `afdem_machino.tif` / `afstdem_machino.tif`
  (0.5mオリジナル解像度)が残置され、認証なしで取得可能。手元の `dem/cog/` に同一ファイルがある。
- CORS設定は `https://yokayoka.github.io` と `localhost` 各ポートを許可済み。研究版を同じオリジン配下の
  サブパスに置けばCORS設定の変更は不要。
- 豪雨後CS立体図タイルの総量は約390MB(`tiles/` 配下の合計、現状は豪雨後CS立体図のみ)。

---

## R1. 版(エディション)の切替方式

**Decision**: Viteのモード機能を用いたビルド時切替とする。`vite build`(既定=公開版)と
`vite build --mode research`(研究版)の2回ビルドする。クライアントコードでは `import.meta.env.VITE_EDITION`
(`.env.research` に `VITE_EDITION=research` を記載、既定は未定義=公開版)で分岐する。

**Rationale**:
- Viteは `import.meta.env.VITE_*` をビルド時に文字列リテラルへ静的置換するため、公開版では研究版専用の分岐
  (パスワード入力画面・復号処理)がデッドコードとして除去され、公開版バンドルに入らない。
- Viteはクライアントに `VITE_` 接頭辞の環境変数しか公開しない。パスワードや研究限定データの所在情報は
  `VITE_` を付けない変数名で扱うことで、誤ってバンドルに埋め込まれる経路を構造的に断てる。
- 既定が公開版になるため FR-016(既定は公開版)を自然に満たす。

**Alternatives considered**:
- 1つのビルドで「パスワードを入れると3時期目が追加される」方式: 実装は最小だが、公開版URLにパスワード
  入力UIと暗号化データが同居し、ユーザー要望の「2つの版」とずれる。公開版の利用者に研究限定データの
  存在を示すことにもなる。却下。
- 別リポジトリ・別ブランチで研究版を管理: コードの二重管理になり、既存機能の改修が両版に反映されにくい
  (憲法 原則IV に反する)。却下。

## R2. パスワード保護の方式(静的サイトでの暗号化)

**Decision**: 研究限定データの設定(豪雨後DEM・豪雨後CS立体図のデータセット定義一式。配信URLを含む)を
平文JSONとして運用者の手元・GitHub Actions Secrets にのみ置き、研究版ビルド時にパスワードで暗号化した
ファイル `restricted.enc.json` を成果物に同梱する。ブラウザはパスワード入力後にこれを取得・復号し、
公開データセットに追加して起動する。

- 鍵導出: PBKDF2-HMAC-SHA256、反復回数 600,000、ソルト16バイト(ビルドごとに乱数)
- 暗号: AES-256-GCM、IV 12バイト(ビルドごとに乱数)。GCMの認証タグにより、誤パスワードは復号失敗として
  確実に検出できる(US2 シナリオ3)。
- 実装: Web Crypto API(`crypto.subtle`)。ブラウザとNode.js(v20以降、`globalThis.crypto`)で同一の
  コードが動くため、暗号化(ビルド時)と復号(実行時)を1つのモジュールで実装・テストできる。

**Rationale**:
- 外部ライブラリを追加せずに標準APIのみで実装できる(憲法 原則II)。サーバー処理不要(原則I)。
- 暗号化対象を「研究限定データの設定」だけに絞ることで、アプリ本体のコードは公開版と共通のまま、
  暗号化の範囲が小さく明確になる。
- 反復回数600,000はOWASP Password Storage Cheat Sheet(2023)のPBKDF2-HMAC-SHA256推奨値。一般的なPCの
  ブラウザで0.3〜1秒程度で、SC-002(2秒以内)に収まる。

**Alternatives considered**:
- StatiCrypt等によるHTML全体の暗号化: ViteのビルドはHTMLとJSが分かれるため、単一HTMLへのインライン化が
  別途必要になり、依存が増える。暗号化範囲を設定に絞る方が単純。却下。
- パスワードのハッシュ照合だけで画面を出し分ける: 所在情報が平文でバンドルに残るため保護にならない。却下。
- Cloudflare Access等の認証付きホスティング: 保護は強いが、独自ドメイン・新サービス・データ移行が必要。
  ユーザー回答(2026-10-11)により不採用。

**限界(spec.md Assumptions に記載済み)**: `restricted.enc.json` は誰でも取得できるため、オフライン総当たりの
耐性はパスワードの強さに依存する。運用ルールとして **ランダム生成の20文字以上、または無作為に選んだ5語以上の
パスフレーズ** を用いる(quickstart.md に記載)。パスワードを知る人はURLを取り出せる。

## R3. 研究限定データの配信元保護(GCS)

**Decision**:
1. `allUsers` のロールを `roles/storage.objectViewer` から `roles/storage.legacyObjectReader` に置き換える。
   後者は `storage.objects.get` のみを含み `storage.objects.list` を含まないため、個別ファイルの取得は
   従来どおり可能なまま、ファイル一覧の取得ができなくなる(uniform bucket-level access 有効のバケットでも
   バケットレベルIAMとして付与可能。既存ポリシーで `projectViewer` に付与済みであることからも確認できる)。
2. 豪雨後DEMと豪雨後CS立体図タイルを、128bit乱数(16進32文字)のプレフィックス配下へ移す。
   例: `gs://mapprofiler-noto-dem/<32桁hex>/afstdem_noto_north_1m.tif`、`.../<32桁hex>/tiles/csmap-afstorm-1m/...`。
   一覧取得ができない以上、このURLは「知っている人だけが取得できるURL(capability URL)」として機能する。
3. 旧オブジェクト(バケット直下の `afstdem_noto_north_1m.tif`、`tiles/csmap-afstorm-1m/`)と、町野地区版
   `*_machino.tif` 3ファイルを削除する。町野地区版は手元 `dem/cog/` に同一ファイルがある。

**Rationale**: 既存バケット・既存CORS設定・既存の公開URL(地震前・地震後DEM)をそのまま使え、
費用や新サービスが増えない。GCSの署名付きURLは最長7日で失効し、静的サイトでは定期的な再発行の仕組みが
必要になるため採らない。

**作業順序(公開サイトの断絶を避ける)**: 新プレフィックスへ**コピー** → Secrets設定 → 新コードをデプロイ
(公開版=2時期、研究版=新URL)→ 動作確認 → 旧オブジェクト・町野版の**削除** → IAM変更 → 確認。
新コードのデプロイ前に旧オブジェクトを削除すると、現行の公開サイトの豪雨後系列が先に欠損する(実害はないが
順序として上記が安全)。

**注意**: 公開オブジェクトは既定で `Cache-Control: public, max-age=3600` のため、削除後も最大1時間程度は
Google側・中間キャッシュに残る可能性がある。確認(SC-004)は削除から1時間以上経ってから最終判定する。

**Alternatives considered**:
- 非公開バケットへ移し、署名付きURLを使う: 上記のとおり失効の問題。却下。
- 研究限定データを別の公開バケットへ移す: 一覧取得の問題は同じで、別途権限設定が必要。利点がない。却下。

## R4. 暗号化ファイルの生成場所と、パスワード等の受け渡し

**Decision**: `vite.config.ts` に小さなViteプラグインを追加し、`mode === "research"` のときだけ動作させる。

- 入力(いずれも `VITE_` 接頭辞なし。`loadEnv(mode, cwd, "")` で読み込む):
  - `RESEARCH_PASSWORD`: パスワード
  - `RESTRICTED_CONFIG_JSON`: 研究限定データ設定の平文JSON文字列(GitHub Actions 用)
  - `RESTRICTED_CONFIG_PATH`: 同JSONファイルのパス(ローカル用。既定 `restricted.config.local.json`)
- ビルド時: `generateBundle` で暗号化して `restricted.enc.json` を出力。入力が欠けていればビルドを失敗させる。
- 開発サーバー時: `configureServer` のミドルウェアで `/restricted.enc.json` を同じ方法で生成して返す。
- 研究版の `index.html` には `transformIndexHtml` で `<meta name="robots" content="noindex, nofollow">` を追加する(FR-008)。
- ローカルの秘密情報は `.env.research.local` と `restricted.config.local.json` に置く。いずれも既存の
  `.gitignore` の `*.local` パターンに該当し、コミットされない(拡張子付きのJSONは `*.local` に該当しないため、
  `restricted.config.local.json` を `.gitignore` に明示追加する)。

**Rationale**: ビルドコマンド1回で研究版が完成し、ローカル開発とCIで同じ経路を通る。秘密情報がソース
ツリー・バンドルに入らない。

## R5. 研究版のURLと、GitHub Pagesへのデプロイ構成

**Decision**: 1つのワークフローで2回ビルドし、公開版を `dist/`、研究版を `dist/research/` に出力して、
1つのPages成果物としてデプロイする。研究版URLは `https://yokayoka.github.io/mapprofiler/research/`。

- 既存の `base: "./"`(相対パス)により、サブディレクトリに置いても資産参照は壊れない。
- 公開版から研究版へのリンクは設けず、README等にも研究版URLを記載しない(FR-008, FR-017)。研究版URLは
  パスワードと一緒に共同研究者へ個別に伝える。
- パスが推測可能でも、保護はパスワード(R2)が担う。パスを秘密にする方式は、ワークフロー(公開リポジトリ)に
  パスを書けないため運用が煩雑になり、保護強度にもほとんど寄与しないため採らない。
- Secrets(`RESEARCH_PASSWORD`, `RESTRICTED_CONFIG_JSON`)が未設定の場合は、研究版のビルドが失敗し、
  ワークフロー全体を失敗させる(公開版もデプロイしない)。Pagesは成果物全体を置き換えるため、研究版だけ
  スキップして公開すると研究版が黙って消える。黙った消失より明示的な失敗を選ぶ(spec Edge Cases)。

## R6. 誤公開の検査(FR-015)

**Decision**: `scripts/check-restricted-leak.mjs`(Node標準ライブラリのみ)を追加し、デプロイ前に `dist/` 配下の
全ファイルをテキストとして走査する。以下のいずれかを含むファイルがあれば、ファイル名と該当語を表示して
終了コード1で終了する。

- 固定の禁止語(リポジトリに書いてよい旧名称): `afstdem`, `csmap-afstorm`
- 秘密由来の禁止語(実行時に環境変数から取得): `RESTRICTED_CONFIG_JSON` 内のすべてのURL、および各URLの
  ランダムプレフィックス、`RESEARCH_PASSWORD`

ローカルでは `npm run build:all` の最後に実行する。研究版の `restricted.enc.json` は暗号文のため、平文の
禁止語は含まれない(含まれていれば暗号化漏れとして検出される)。

将来、配布元の了承を得て3時期を一般公開する際(US5)は、研究限定データを公開設定へ移し、検査用の固定禁止語・
秘密を外す(quickstart.md の手順)。検査を無効化する特別なスイッチは設けない(スイッチの誤用自体が誤公開の
経路になるため)。

## R7. パスワード入力の保持(FR-007)

**Decision**: 正しいパスワードで復号した**研究限定データ設定(平文JSON)**を `sessionStorage` に保存し、
同じタブの再読み込みでは再入力を省略する。パスワード自体はどこにも保存しない。`sessionStorage` はタブを
閉じると消えるため、FR-007 を満たす。`sessionStorage` が使えない環境(プライベートモードの一部等)では
毎回入力を求める(try/catchで握りつぶす)。

**Alternatives considered**: 導出鍵を保存する案もあるが、保存対象の機密度は同じで実装が増えるだけのため却下。
`localStorage` はタブを閉じても残るため FR-007 に反する。

## R8. アプリ本体の改修範囲

**Decision**: 起動処理を「データセット定義を受け取って起動する関数」に切り出す。

- `src/config/datasets.ts`: 豪雨後DEM・豪雨後CS立体図の定義を削除(公開データのみの定義になる)。
- `src/map/mapView.ts`: `tileLayers` を直接importせず、引数で受け取る。
- `src/main.ts`: 画面構築・イベント登録部分を `startApp(config)` に移し、エントリーポイントは
  公開版なら即 `startApp(publicConfig)`、研究版ならパスワード入力画面 → 復号 → `startApp(merge(public, restricted))`。
- 公開・研究限定の設定を結合する純粋関数(`mergeEditionConfig`)と、研究限定設定JSONの検証関数
  (`parseRestrictedConfig`)をユニットテスト対象とする(憲法 原則V。暗号処理と同様、誤ると保護・表示が壊れる)。

隆起補正(`pre-earthquake` 固定)、地形変化量・地質構造オーバーレイ、測線出力は変更不要。
