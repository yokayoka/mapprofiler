# Tasks: 2時期公開版とパスワード保護付き3時期版の分離

**Input**: Design documents from `/specs/005-public-and-protected-editions/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: 憲法 原則V により、暗号化・復号と研究限定設定の検証・結合(コアロジック)のユニットテストを含める。UIのテストは任意のため含めない(目視確認は quickstart.md)。

**Organization**: ユーザーストーリー単位。US3(到達不能)はコード側の検査と運用手順(GCS)に分かれ、GCSの取り消せない操作は最後に運用者確認を経て行う。

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [X] T001 `.gitignore` に `restricted.config.local.json` を追加する(`.env.research.local` は既存の `*.local` で除外済みであることを確認)
- [X] T002 [P] `.env.research` を新規作成し `VITE_EDITION=research` の1行のみを記載する(秘密情報は書かない)
- [X] T003 [P] `package.json` に scripts を追加: `dev:research`(`vite --mode research`)、`build:research`(`tsc -b && vite build --mode research --outDir dist/research --emptyOutDir false`)、`check:leak`(`node scripts/check-restricted-leak.mjs dist`)、`build:all`(`npm run build && npm run build:research && npm run check:leak`)

---

## Phase 2: Foundational(全ストーリーの前提)

- [X] T004 `src/types.ts` に `EditionConfig`(demDatasets, tileLayers)、`RestrictedConfig`(version: 1, demDatasets, tileLayers)、`EncryptedEnvelope`(contracts/restricted-config.md §2)の型を追加する
- [X] T005 [P] `src/config/edition.ts` を新規作成: `EDITION`(`import.meta.env.VITE_EDITION === "research" ? "research" : "public"`)、`publicEditionConfig`(datasets.ts の demDatasets/tileLayers)、`parseRestrictedConfig(json)`(data-model.md の検証規則)、`mergeEditionConfig(base, restricted)`(公開→研究限定の順、id重複でエラー)
- [X] T006 [P] `tests/unit/restrictedConfig.test.ts` を新規作成(検証・結合は環境非依存の `src/config/restrictedConfig.ts` に分離): 正常な設定の解析、必須フィールド欠落・`version` 不一致・`http://` URL(localhost以外)・`crs` 不正でのエラー、結合順、id重複エラー
- [X] T007 `src/map/mapView.ts` の `initMapView` を `initMapView(containerId, tileLayers: TileLayerConfig[])` に変更し、`config/datasets` からの `tileLayers` 直接importをやめる(`defaultTileLayerId` は従来どおり、見つからなければ先頭)
- [X] T008 `src/main.ts` の画面構築・イベント登録をすべて `src/app.ts` の `export function startApp(config: EditionConfig): void` に移し、`demDatasets` 参照を `config.demDatasets`、`initMapView` 呼び出しに `config.tileLayers` を渡すよう変更する。`src/main.ts` は一時的に `startApp(publicEditionConfig)` を呼ぶだけにする(挙動は変更前と同一であること)

**Checkpoint**: `npm run test` と `npm run build` が成功し、`npm run dev` で従来どおり動く。

---

## Phase 3: User Story 1 - 公開版で2時期の断面図を比較する (P1) 🎯 MVP

**Goal**: 公開版から豪雨後DEMと豪雨後CS立体図を完全に取り除く。

**Independent Test**: `npm run build` → `npm run preview` で断面図・凡例・PNG・背景地図に豪雨後DEMとCS立体図が出ないこと、既存機能が動くこと(quickstart.md A-1)。

- [X] T009 [US1] `src/config/datasets.ts` から `id: "post-rainfall"` のDEM定義と `id: "post-rainfall-cs-1m"` のタイル定義を削除し、冒頭コメントを「公開データのみ。研究限定データ(豪雨後DEM・豪雨後CS立体図)は暗号化された研究限定設定で研究版にのみ追加する(005)」に更新する。旧URLやファイル名をコメントにも残さない
- [X] T010 [US1] `src/config/datasets.ts` の `GCS_BUCKET_BASE` 周辺コメントから「町野地区限定版(`*_machino.tif`)は同バケットに残置」の記述を削除・修正する(quickstart.md B-4 で削除予定のため)
- [X] T011 [US1] リポジトリ全体(`src/`, `index.html`, `README.md`, `maptiles.md`)を `afstdem` / `csmap-afstorm` で検索し、ビルド成果物に入りうる箇所が残っていないことを確認する(`specs/` 配下の過去の記録は対象外)。`maptiles.md` に豪雨後CS立体図のURLがあれば削除する
- [X] T012 [US1] `npm run build` を実行し、`dist/` を `afstdem` / `csmap-afstorm` で検索してヒット0件、かつ `dist/` にパスワード入力画面の文言(`password-gate` 関連の翻訳キー文字列)が含まれないこと(研究版コードがツリーシェイクされていること)を確認する

**Checkpoint**: 公開版単独で出荷可能。

---

## Phase 4: User Story 2 - パスワードを入力して研究版で3時期を比較する (P1)

**Goal**: 研究版ビルドとパスワード入力画面、復号、3時期での起動。

**Independent Test**: `npm run dev:research` で quickstart.md A-2 の観点を満たす。

### Tests

- [X] T013 [P] [US2] `tests/unit/restrictedConfigCrypto.test.ts` を新規作成: 暗号化→復号の往復で平文一致、誤パスワードで `WrongPasswordError`、`format`/`version`/アルゴリズム名不正・base64破損で `InvalidEnvelopeError`、同じ入力でもsalt・ivが毎回異なること、既定の反復回数が600000であること(テスト内の往復は `iterations` を小さく指定して高速化)

### Implementation

- [X] T014 [US2] `src/research/restrictedConfigCrypto.ts` を新規作成(contracts/restricted-config.md §3): `globalThis.crypto.subtle` のみを使い、PBKDF2-SHA256 → AES-256-GCM で `encryptRestrictedConfig` / `decryptRestrictedConfig`、`WrongPasswordError` / `InvalidEnvelopeError`、base64 変換は `btoa`/`atob`(Node 20 でも利用可)で実装する
- [X] T015 [US2] `vite.config.ts` に研究版プラグインを追加(research.md R4、contracts/build-and-deploy.md): `defineConfig(({ mode }) => ...)` 形式にし、`mode === "research"` のとき `loadEnv(mode, process.cwd(), "")` で `RESEARCH_PASSWORD` と `RESTRICTED_CONFIG_JSON`/`RESTRICTED_CONFIG_PATH`(既定 `restricted.config.local.json`)を読む。`parseRestrictedConfig` で検証後に暗号化し、`generateBundle` で `restricted.enc.json` を emit、`configureServer` で `/restricted.enc.json` を返す。入力欠如・検証失敗時はわかりやすいエラーで停止。`transformIndexHtml` で `<meta name="robots" content="noindex, nofollow">` を追加する。既存の `base: "./"` と `test` 設定は維持する
- [X] T016 [P] [US2] `src/i18n/translations.ts` に研究版用の翻訳キーを ja/en で追加する(contracts/password-gate-ui.md の表: 研究版タイトル、説明、パスワードラベル、開くボタン、確認中、誤パスワード、読込失敗、利用条件の注意書き、研究版バッジ)
- [X] T017 [US2] `src/research/passwordGate.ts` を新規作成: `export async function unlockRestrictedConfig(): Promise<RestrictedConfig>`。`sessionStorage`(キー `mapprofiler-restricted-config`、try/catch で保護)に有効な保存値があれば即返す。なければ `#app` にパスワード入力画面(contracts/password-gate-ui.md)を描画し、`./restricted.enc.json` を fetch、入力されたパスワードで復号・`parseRestrictedConfig`、成功で保存して画面を消して返す。誤パスワードは入力欄を空にしてエラー表示、取得・形式エラーは読込失敗表示。言語切替ボタンを置く
- [X] T018 [US2] `src/app.ts` の `startApp` に省略可能な第2引数 `options?: { researchEdition?: boolean }` を追加し、研究版ではヘッダーに研究版バッジ、コントロール欄末尾に利用条件の注意書き(FR-010)を表示、`document.title` を研究版タイトルにする
- [X] T019 [US2] `src/main.ts` を最終形にする: `EDITION === "research"` のときのみ `await import("./research/passwordGate")` で `unlockRestrictedConfig()` → `startApp(mergeEditionConfig(publicEditionConfig, restricted), { researchEdition: true })`、それ以外は `startApp(publicEditionConfig)`
- [X] T020 [P] [US2] `src/style.css` にパスワード入力画面・研究版バッジ・注意書きのスタイルを追加する(既存の配色・余白に合わせる)
- [X] T021 [US2] ローカル用の `restricted.config.local.json` と `.env.research.local` を、現行の豪雨後データURL(移動前)で作成し、`npm run dev:research` で quickstart.md A-2 の確認を行う(両ファイルが `git status` に出ないことも確認)

**Checkpoint**: 研究版がローカルで3時期として動作する。

---

## Phase 5: User Story 3 - パスワードを知らない人は豪雨後データに到達できない (P1)

**Goal**: 成果物の誤公開検査とデプロイ構成。GCS側の保護は運用者確認後に実施。

**Independent Test**: `npm run build:all` が `OK` で終わり、意図的に混入させると失敗する(quickstart.md A-3)。GCS手順後に quickstart.md B-6 の結果が期待どおり。

- [X] T022 [US3] `scripts/check-restricted-leak.mjs` を新規作成(contracts/build-and-deploy.md): Node標準ライブラリのみ。固定禁止語 `afstdem`, `csmap-afstorm`、`RESTRICTED_CONFIG_JSON`(無ければ `RESTRICTED_CONFIG_PATH` 既定 `restricted.config.local.json`)内の全URLと32桁16進プレフィックス、`RESEARCH_PASSWORD`(`.env.research.local` から読む処理も含める。CIでは環境変数)を禁止語とし、対象ディレクトリ配下を再帰走査。違反は `LEAK: <path>: <種類>`(秘密そのものは出力しない)、終了コード 0/1/2
- [X] T023 [US3] `npm run build:all` を実行して `OK` を確認し、quickstart.md A-3 の混入テスト(豪雨後DEM定義を一時的に datasets.ts に貼る)で終了コード1になることを確認して元に戻す
- [X] T024 [US3] `.github/workflows/deploy.yml` を更新: `npm run build` の後に `npm run build:research` と `npm run check:leak` を追加し、両ステップに `env: RESEARCH_PASSWORD: ${{ secrets.RESEARCH_PASSWORD }}`、`RESTRICTED_CONFIG_JSON: ${{ secrets.RESTRICTED_CONFIG_JSON }}` を渡す。Secrets 未設定時に研究版ビルドが失敗してデプロイされないことをコメントで明記する
- [X] T025 [US3] `npm run preview` で `http://localhost:4173/` (公開版)と `http://localhost:4173/research/`(研究版、`restricted.enc.json` を相対パスで取得できること)を確認する
- [ ] T026 [US3] (運用・要確認)quickstart.md B-1〜B-2: 新プレフィックスへのコピー、`restricted.config.local.json` の更新、GitHub Secrets 登録。**コピーとSecrets登録は運用者の確認後に実施**
- [ ] T027 [US3] (運用・要確認)quickstart.md B-3: `main` へマージ・デプロイ・両版の確認(公開版URLに研究版へのリンクがないことも確認)
- [ ] T028 [US3] (運用・取り消し不可・要確認)quickstart.md B-4〜B-6: 旧オブジェクトと町野地区版の削除、`allUsers` を `roles/storage.legacyObjectReader` へ変更、1時間以上後に最終確認

---

## Phase 6: User Story 4 - パスワード変更・利用打ち切り (P2)

**Goal**: 手順の文書化と、手順が実際に機能することの確認。

- [X] T029 [US4] quickstart.md C の手順が実装(ワークフロー・Secrets・`restricted.enc.json` のビルドごとの再暗号化)と整合していることを確認し、必要なら修正する。ローカルで `.env.research.local` のパスワードを変えて `build:research` し、旧パスワードで入れないことを確認する

---

## Phase 7: User Story 5 - 配布元の了承後に3時期を一般公開 (P3)

- [X] T030 [US5] quickstart.md D の手順が、実装したファイル名・禁止語の定義場所と一致していることを確認し、必要なら修正する

---

## Phase 8: Polish & Cross-Cutting

- [X] T031 [P] `README.md` を更新: 冒頭の説明を「公開版は地震前・地震後の2時期。豪雨後DEMは配布元の了承待ちのため研究版(パスワード保護)でのみ利用」に、運用者向け設定に研究版のビルド・秘密情報の置き場所・`check:leak` を追記し、詳細は `specs/005-public-and-protected-editions/quickstart.md` を参照させる。研究版のURL・パスワード・新プレフィックスは書かない。隆起補正セクションの「地震前DEMに加算」の説明は維持
- [X] T032 [P] `.specify/memory/constitution.md` は変更しない(plan.md Constitution Check で整合確認済み)。代わりに plan.md の注記が最新であることを確認する
- [X] T033 `npm run lint`、`npm run test`、`npm run build:all` がすべて成功することを確認する
- [ ] T034 両版で既存機能(隆起補正、地形変化量、地質構造Φ・μ、KML/Shapefile、地図PNG、断面図PNG、線の色・太さ、フォントサイズ、言語切替)を目視確認する(SC-007、憲法 Workflow)

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → 各ストーリー。
- US1(Phase 3)は Phase 2 のみに依存。
- US2(Phase 4)は Phase 2 に依存。T014 → T015、T014+T016 → T017 → T019。
- US3(Phase 5)は US1・US2 に依存(両版のビルドが必要)。T026 → T027 → T028 は順序厳守(research.md R3)。
- US4・US5 は US3 完了後。
- Polish は最後。T028(取り消し不可)は Polish 完了・マージ後でもよい。

## Parallel Opportunities

- Phase 1: T002, T003
- Phase 2: T005 と T006(別ファイル)、その後 T007 → T008
- US2: T013・T016・T020 は T014 と並行可能

## Implementation Strategy

1. MVP = Phase 1〜3(公開版の2時期化)。この時点で公開版から豪雨後DEMは消えるが、GCS上のデータは残る。
2. Phase 4〜5 のコード部分(T013〜T025)で研究版と検査を完成させ、ローカルで確認。
3. 運用者確認のうえ T026〜T028 で GCS を保護し、デプロイ。
4. US4・US5 の手順確認と Polish。
