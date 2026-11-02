# Contract: 研究限定データ設定と暗号化ファイル

## 1. 平文の研究限定データ設定(RestrictedConfig)

置き場所: 運用者の手元 `restricted.config.local.json`(gitignore対象)、GitHub Actions Secret `RESTRICTED_CONFIG_JSON`。
**公開リポジトリにコミットしてはならない。**

例(URLのプレフィックスは架空の値):

```json
{
  "version": 1,
  "demDatasets": [
    {
      "id": "post-rainfall",
      "label": { "ja": "豪雨後(2024年)", "en": "Post-rainfall (2024)" },
      "cogUrl": "https://storage.googleapis.com/mapprofiler-noto-dem/0123456789abcdef0123456789abcdef/afstdem_noto_north_1m.tif",
      "crs": "EPSG:6675",
      "resolutionM": 1,
      "color": "#55A868"
    }
  ],
  "tileLayers": [
    {
      "id": "post-rainfall-cs-1m",
      "label": { "ja": "豪雨後CS立体図(1mDEM)", "en": "Post-rainfall CS relief map (1m DEM)" },
      "urlTemplate": "https://storage.googleapis.com/mapprofiler-noto-dem/0123456789abcdef0123456789abcdef/tiles/csmap-afstorm-1m/tiles/{z}/{x}/{y}.webp",
      "attribution": {
        "ja": "出典: 国土交通省北陸地方整備局のDEMより作成",
        "en": "Source: Created from DEM by the Hokuriku Regional Development Bureau, MLIT Japan"
      },
      "maxZoom": 18
    }
  ]
}
```

検証規則は [data-model.md](../data-model.md) の RestrictedConfig を参照。

## 2. 暗号化ファイル(`restricted.enc.json`)

研究版の成果物ルート(`dist/research/restricted.enc.json`)に出力。研究版のページから相対パス
`./restricted.enc.json` で取得する。

```json
{
  "format": "mapprofiler-restricted",
  "version": 1,
  "kdf": { "name": "PBKDF2", "hash": "SHA-256", "iterations": 600000, "salt": "<base64 16バイト>" },
  "cipher": { "name": "AES-GCM", "iv": "<base64 12バイト>" },
  "ciphertext": "<base64: AES-256-GCM(平文JSONのUTF-8) + 16バイト認証タグ>"
}
```

- 鍵: `PBKDF2(password(UTF-8), salt, iterations, SHA-256)` → AES-GCM 256bit 鍵。
- salt・iv はビルドごとに暗号論的乱数で生成する(同じパスワードでもビルドごとに暗号文が変わる)。
- 復号時、`format` / `version` / アルゴリズム名が想定外なら「形式不正」エラー、AES-GCMの認証失敗は
  「パスワード不一致」エラーとして区別する。

## 3. モジュールAPI(`src/research/restrictedConfigCrypto.ts`)

ブラウザ・Node.js(v20以降)の両方で動作する(`globalThis.crypto.subtle` のみ使用)。

```ts
export const PBKDF2_ITERATIONS = 600_000;

export function encryptRestrictedConfig(
  plaintextJson: string,
  password: string,
  options?: { iterations?: number },  // テスト高速化用。本番は既定値
): Promise<EncryptedEnvelope>;

/** パスワード不一致時は WrongPasswordError、形式不正時は InvalidEnvelopeError を投げる。 */
export function decryptRestrictedConfig(
  envelope: unknown,
  password: string,
): Promise<string>;

export class WrongPasswordError extends Error {}
export class InvalidEnvelopeError extends Error {}
```

`src/config/edition.ts`:

```ts
export function parseRestrictedConfig(json: string): RestrictedConfig;   // 検証失敗で Error
export function mergeEditionConfig(base: EditionConfig, restricted: RestrictedConfig): EditionConfig;
```
