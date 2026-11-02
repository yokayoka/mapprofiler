# Data Model: 2時期公開版とパスワード保護付き3時期版の分離

**Feature**: 005-public-and-protected-editions | **Date**: 2026-10-11

既存の `DemDatasetConfig` / `TileLayerConfig`(`src/types.ts`)は変更しない。「公開区分」(spec.md Key Entities)は
フィールドとしては持たず、**どの設定ソースに定義されているか**で表す(公開=リポジトリ内の
`src/config/datasets.ts`、研究限定=暗号化された研究限定データ設定)。こうすることで、研究限定データの定義が
公開リポジトリ・公開版バンドルに一切現れない。

## Edition(版)

| 値 | 決まり方 | データ | パスワード |
|---|---|---|---|
| `public` | `import.meta.env.VITE_EDITION` が未定義(既定) | 公開設定のみ | なし |
| `research` | `VITE_EDITION === "research"`(`vite --mode research`) | 公開設定 + 研究限定設定 | 必須 |

## EditionConfig(アプリ起動時に渡す設定)

```ts
interface EditionConfig {
  demDatasets: DemDatasetConfig[];   // 断面図に使うDEM(表示順)
  tileLayers: TileLayerConfig[];     // 背景地図の候補(表示順)
}
```

- 公開版: `{ demDatasets: 公開DEM, tileLayers: 公開タイル }`
- 研究版: `mergeEditionConfig(公開, 研究限定)` の結果
- 起動後は不変。

## RestrictedConfig(研究限定データ設定・平文)

運用者の手元(`restricted.config.local.json`)と GitHub Actions Secret(`RESTRICTED_CONFIG_JSON`)にのみ存在する。
形式は [contracts/restricted-config.md](./contracts/restricted-config.md)。

```ts
interface RestrictedConfig {
  version: 1;
  demDatasets: DemDatasetConfig[];   // 例: 豪雨後DEM 1件
  tileLayers: TileLayerConfig[];     // 例: 豪雨後CS立体図 1件
}
```

**検証規則(`parseRestrictedConfig`)**:
- `version === 1`
- `demDatasets` / `tileLayers` は配列(空配列は許容)。各要素は既存型の必須フィールドをすべて持つ。
  `label` / `attribution` は `ja` / `en` の両方を持つ。
- `cogUrl` / `urlTemplate` は `https://` で始まる(ローカル開発で `http://localhost` を使う場合のみ `http://localhost` を許容)。
- `crs === "EPSG:6675"`、`resolutionM > 0`、`maxZoom` は正の整数。
- 不正な場合は理由を含むエラーを投げる(ビルド時は失敗、実行時は「設定の読み込みに失敗しました」表示)。

**結合規則(`mergeEditionConfig`)**:
- 並び順は「公開の後に研究限定」(断面図の凡例が 地震前 → 地震後・豪雨前 → 豪雨後 の時系列になる)。
- `id` が公開設定と重複する場合はエラー(上書きによる取り違えを防ぐ)。

## EncryptedEnvelope(`restricted.enc.json`)

研究版の成果物に同梱される唯一の研究限定データ。形式は [contracts/restricted-config.md](./contracts/restricted-config.md)。

```ts
interface EncryptedEnvelope {
  format: "mapprofiler-restricted";
  version: 1;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string /* base64 */ };
  cipher: { name: "AES-GCM"; iv: string /* base64 */ };
  ciphertext: string; /* base64。平文は RestrictedConfig の JSON(UTF-8) */
}
```

## Unlock状態(研究版のみ)

```text
[locked] --正しいパスワード--> [unlocking: 鍵導出・復号] --成功--> [unlocked: startApp]
   ^                                    |
   +------------誤パスワード(復号失敗)----+   → エラー表示、再入力可
[locked] --sessionStorageに復号済み設定あり--> [unlocked](再入力なし)
[locked] --restricted.enc.json の取得失敗/形式不正--> [error](再読み込みを促す表示)
```

- `sessionStorage` キー: `mapprofiler-restricted-config`(値は RestrictedConfig の JSON)。保存値が
  `parseRestrictedConfig` で不正と判定された場合は削除して `locked` に戻る。
- パスワード文字列はメモリ上で復号に使った後に保持しない。
