# Implementation Plan: 2時期公開版とパスワード保護付き3時期版の分離

**Branch**: `005-public-and-protected-editions` | **Date**: 2026-10-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-public-and-protected-editions/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

同じコードベースから、Viteのモード切替で「公開版(地震前・地震後の2時期)」と「研究版(3時期・パスワード保護)」の
2つを静的にビルドし、GitHub Pagesの `/mapprofiler/` と `/mapprofiler/research/` に配置する。豪雨後DEMと
豪雨後CS立体図の定義はリポジトリから取り除き、運用者の手元とGitHub Actions Secretsにのみ置く。研究版のビルド時に
これをWeb Crypto(PBKDF2-SHA256 60万回 → AES-256-GCM)で暗号化して同梱し、ブラウザでパスワード入力後に復号して
公開データセットに追加する(research.md R1, R2, R4)。データ配信元(GCS)は、ファイル一覧の公開を止め、豪雨後データを
推測不能なプレフィックスへ移し、旧オブジェクトと未使用の町野地区版(0.5mオリジナル)を削除する(R3)。デプロイ前に
成果物を走査して豪雨後データの所在が平文で含まれていないことを検査する(R6)。

## Technical Context

**Language/Version**: TypeScript 5.x(変更なし)。ビルド補助スクリプトは Node.js 20+ の ESM(`.mjs`)

**Primary Dependencies**: 新規の外部ライブラリは追加しない。暗号は Web Crypto API(ブラウザ・Node共通の
`globalThis.crypto.subtle`)。Vite のモード・`loadEnv`・プラグインフック(`generateBundle` / `configureServer` /
`transformIndexHtml`)を使用

**Storage**: GCS バケット `mapprofiler-noto-dem`(既存)。ブラウザ側は `sessionStorage`(研究版の復号済み設定のみ)

**Testing**: vitest(既存)。暗号化・復号の往復、誤パスワード検出、形式不正検出、研究限定設定の検証・結合を
ユニットテスト化(憲法 原則V)。誤公開検査スクリプトは小さなテスト用ディレクトリで動作確認

**Target Platform**: デスクトップ向けモダンWebブラウザ(Web Crypto必須。既存の対象ブラウザはすべて対応)、
GitHub Pages、GitHub Actions(Node 20)

**Project Type**: 単一のフロントエンドWebアプリ(変更なし)+ビルド/デプロイ工程の拡張

**Performance Goals**: 研究版のパスワード入力から地図表示まで2秒以内(SC-002。鍵導出0.3〜1秒程度を想定)。
公開版の初期表示時間は現状から悪化させない(公開版バンドルに研究版コードを含めない)

**Constraints**: パスワード・研究限定データのURLはリポジトリ・公開版バンドルに平文で含めない(FR-003, FR-006, FR-009)。
`VITE_` 接頭辞の環境変数に秘密を入れない。サーバー処理・認証基盤は追加しない(憲法 原則I)

**Scale/Scope**: 新規モジュール3つ(暗号、版設定、パスワード入力画面)、Viteプラグイン1つ、検査スクリプト1つ、
`main.ts` / `mapView.ts` の起動処理の切り出し、ワークフロー更新、GCS運用手順(コード外)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 静的サイト・サーバーレス | PASS | 両版とも静的ファイルのみ。暗号化はビルド時、復号はブラウザ内で完結。認証サーバー・プロキシは追加しない(research.md R2) |
| II. 軽量性・パフォーマンス優先 | PASS | 新規依存なし(Web Crypto標準API)。公開版バンドルからは研究版の分岐がビルド時に除去される(R1)。COGのRange Request読み込みは変更なし |
| III. 地理空間データの正確性 | PASS | 座標変換・サンプリング処理は変更しない。データセットの結合は順序とid重複検査をテストで保証する |
| IV. シンプルさ優先(YAGNI) | PASS | 個人アカウント・アクセスログ・期限付きURLは作らない(spec Assumptions)。版の違いは「研究限定設定を足すか否か」の1点に集約 |
| V. コアロジックのテスト必須 | PASS | 暗号化・復号、設定の検証・結合をユニットテスト対象とする(`tests/unit/restrictedConfigCrypto.test.ts`, `tests/unit/edition.test.ts`) |
| Tech Constraints: 複数時期(地震前後・豪雨前後)の比較 | PASS(注記) | 研究版で3時期比較を提供する。公開版の2時期構成は配布元の了承待ちの一時的状態であり、了承後の一般公開手順を quickstart.md D に定める |
| Tech Constraints: オリジナル解像度で配信しない | PASS(是正) | 現状は未使用の町野地区版(0.5m)が公開バケットにあり違反状態。本機能の運用手順(quickstart.md B-4)で削除し是正する |
| Workflow: PNG出力の実ブラウザ目視確認 | 対応 | 両版で断面図PNG・地図PNGを目視確認する(quickstart.md B-3) |

**Post-Phase 1 再評価**: data-model.md・contracts 作成後も判定に変更なし。違反なし(Complexity Tracking 不要)。

## Project Structure

### Documentation (this feature)

```text
specs/005-public-and-protected-editions/
├── plan.md              # This file
├── research.md          # Phase 0: 方式選定(R1〜R8)
├── data-model.md        # Phase 1: Edition / EditionConfig / RestrictedConfig / EncryptedEnvelope / Unlock状態
├── quickstart.md        # Phase 1: 動作確認 + 運用手順書(初回切替・パスワード変更・一般公開)
├── contracts/
│   ├── restricted-config.md   # 平文設定・暗号化ファイル形式・モジュールAPI
│   ├── build-and-deploy.md    # npm scripts・環境変数・誤公開検査・ワークフロー
│   └── password-gate-ui.md    # パスワード入力画面の文言と振る舞い
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── main.ts                       # 変更: エントリーポイント。版に応じて startApp を直接呼ぶ/パスワード画面を経由
├── app.ts                        # 新規: 既存 main.ts の画面構築・イベント登録を startApp(config: EditionConfig) に移設
├── types.ts                      # 変更: EditionConfig / RestrictedConfig / EncryptedEnvelope を追加
├── config/
│   ├── datasets.ts               # 変更: 豪雨後DEM・豪雨後CS立体図の定義を削除(公開データのみ)
│   └── edition.ts                # 新規: EDITION 判定、parseRestrictedConfig、mergeEditionConfig
├── research/
│   ├── restrictedConfigCrypto.ts # 新規: 暗号化・復号(ブラウザ/Node共通)
│   └── passwordGate.ts           # 新規: パスワード入力画面、sessionStorage 保持、復号 → 設定を返す
├── map/
│   └── mapView.ts                # 変更: tileLayers を引数で受け取る
└── i18n/
    └── translations.ts           # 変更: パスワード画面・研究版バッジ・利用条件の文言(ja/en)

scripts/
└── check-restricted-leak.mjs     # 新規: 誤公開検査

tests/unit/
├── restrictedConfigCrypto.test.ts  # 新規: 往復・誤パスワード・形式不正・ビルドごとの乱数
└── edition.test.ts                 # 新規: 設定検証・結合順・id重複エラー

vite.config.ts                    # 変更: 研究版プラグイン(暗号化ファイル出力・開発サーバー配信・noindex付与)
.env.research                     # 新規(コミット): VITE_EDITION=research のみ
.gitignore                        # 変更: restricted.config.local.json を追加
package.json                      # 変更: dev:research / build:research / build:all / check:leak
.github/workflows/deploy.yml      # 変更: 研究版ビルドと誤公開検査、Secrets の受け渡し
README.md                         # 変更: 2版構成・運用手順への参照(研究版URLは記載しない)
```

**Structure Decision**: 既存の単一フロントエンド構成を維持する。研究版固有のコードは `src/research/` にまとめ、
公開版ではエントリーポイントからの動的importがビルド時に除去されることを `check:leak` とバンドル内容の確認で担保する。

## 実施順序の要点

1. コード(公開版の2時期化・研究版・検査・ワークフロー)を実装し、ローカルで `build:all` と目視確認。
2. GCSで新プレフィックスへ**コピー**、Secrets 登録(quickstart.md B-1, B-2)。
3. `main` へマージ・デプロイ・確認(B-3)。
4. 旧オブジェクト・町野地区版の削除、IAM変更、最終確認(B-4〜B-6)。**取り消せない操作のため、実施前に運用者の確認を取る。**

## Complexity Tracking

違反なし。
