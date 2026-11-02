# MapProfiler

能登半島北部を対象とした、複数時期のDEM(数値標高モデル)から任意の測線の断面図を作成するWebGISツールです。
GitHub Pages上で動作する静的サイトとして実装されています(サーバー処理なし)。

公開版では、一般公開されている **地震前・地震後(豪雨前)の2時期** のDEMで断面図を比較できます。
豪雨後DEMはデータ配布元の公開了承を得るまで研究目的に限って利用しており、公開版には含めていません
(005-public-and-protected-editions)。

詳細な仕様は [`specs/001-dem-cross-section/`](./specs/001-dem-cross-section/) を参照してください。

## 開発者向けセットアップ

### 必要環境

- Node.js（LTS推奨)

### セットアップ

```bash
npm install
```

### 開発サーバー起動

```bash
npm run dev
```

### ユニットテスト

```bash
npm run test
```

座標変換・DEMサンプリング・断面図生成ロジックのユニットテストを実行します(憲法 原則V)。

### ビルド

```bash
npm run build
```

`dist/` に静的ファイル一式が生成されます。

### Lint

```bash
npm run lint
```

## 隆起補正断面図(003-uplift-correction)

能登半島地震では地域ごとに大きく異なる量の隆起が発生しました。断面図作成後、コントロール欄の
「隆起補正」セクションで隆起量(m)を入力し「隆起補正後の地震前地形を表示する」にチェックすると、
地震前DEMの標高値に隆起量を加算した系列が追加表示されます。地すべり等の地形改変が起きなかった
区間では、この系列が地震後の系列とほぼ重なって見えます。隆起量の変更はDEMの再取得を伴わず即座に
反映されます。詳細は [`specs/003-uplift-correction/`](./specs/003-uplift-correction/) を参照して
ください。

補正の対象は `src/config/datasets.ts` の `demDatasets` 内、`id: "pre-earthquake"` のデータセット
固定です(断面全体で隆起量が一定とみなす簡易モデル)。

## 測線Shapefileダウンロード(004-transect-shapefile-export)

地図上で測線(始点・終点)を指定すると、「測線をShapefileでダウンロード」ボタンが有効になり、
測線を1本のポリライン(始点→終点、WGS84座標系)として含むESRI Shapefile一式
(`.shp`/`.shx`/`.dbf`/`.prj`)をまとめたzipファイルをダウンロードできます。QGISやArcGISなど
他のGISソフトウェアにそのまま読み込めます。断面図を作成する前でも、測線さえ指定していれば
ダウンロード可能です(既存の「測線をKMLでダウンロード」ボタンと同じ条件)。

## 公開版と研究版(005-public-and-protected-editions)

同じコードから2つの版をビルドします。

| 版 | DEM | ビルド | 開発サーバー |
|---|---|---|---|
| 公開版 | 地震前・地震後(豪雨前) | `npm run build` → `dist/` | `npm run dev` |
| 研究版 | 上記 + 豪雨後(パスワード保護) | `npm run build:research` → `dist/research/` | `npm run dev:research` |

- 研究限定データ(豪雨後DEM・豪雨後CS立体図)の定義はリポジトリに含めません。運用者の手元の
  `restricted.config.local.json` と GitHub Actions Secrets(`RESTRICTED_CONFIG_JSON`)にのみ置き、
  研究版のビルド時にパスワード(`.env.research.local` / Secret `RESEARCH_PASSWORD`)で暗号化して同梱します。
  どちらのファイルも `.gitignore` 対象です。**`VITE_` で始まる変数名に秘密情報を入れないでください**
  (クライアントのバンドルに埋め込まれます)。
- `npm run build:all` は両版をビルドしたあと `npm run check:leak` で、研究限定データの所在やパスワードが
  成果物に平文で含まれていないかを検査します。デプロイのワークフローでも同じ検査を行い、違反があれば中止します。
- 設定ファイルの形式、初回の切替手順、パスワード変更、配布元の了承後に3時期を一般公開する手順は
  [`specs/005-public-and-protected-editions/quickstart.md`](./specs/005-public-and-protected-editions/quickstart.md)
  を参照してください。

## 運用者向け設定

エンドユーザー向けの設定変更UIは提供していません(FR-015)。以下の設定はビルド前に
`src/config/datasets.ts` を編集し、`npm run build` で反映してください。

### 背景タイル地図(`tileLayerConfig`)

```ts
export const tileLayerConfig: TileLayerConfig = {
  urlTemplate: "https://.../{z}/{x}/{y}.png",
  attribution: "...",
  maxZoom: 18,
};
```

- `urlTemplate`: LeafletのタイルURLテンプレート。
- **CORSを許可する配信元を指定してください。** 「地図をPNGでダウンロード」機能(User Story 4)は
  タイル画像をcanvasに合成するため、配信元が `Access-Control-Allow-Origin` を返さない場合は
  ダウンロードに失敗します(画面にエラーメッセージが表示されます)。
- 無効・到達不能なアドレスを設定した場合でも、地図はフォールバック表示となり、断面図の作成機能は
  引き続き利用できます(Edge Cases)。

### DEMデータセット(`demDatasets`)

ここには一般公開されているデータのみを設定します(研究限定データは上記「公開版と研究版」を参照)。

```ts
export const demDatasets: DemDatasetConfig[] = [
  {
    id: "pre-earthquake",
    label: "地震前",
    cogUrl: "https://.../pre-earthquake.tif",
    crs: "EPSG:6675",
    resolutionM: 0.5,
    color: "#4C72B0",
  },
  // ...
];
```

- `cogUrl`: COG(Cloud Optimized GeoTIFF)形式、EPSG:6675のDEMファイルのURL。
  **HTTP Range Requestおよび(必要に応じて)CORSを許可する配信元を指定してください。**
  0.5m解像度のDEMは容量が大きく、GitHubの単一ファイルサイズ上限を超える可能性が高いため、
  リポジトリ内ではなく外部の静的ストレージ(オブジェクトストレージ・CDN等)への配置を推奨します。
- `id` は配列内で一意にしてください。
- `color` は断面図上でのその時期の線の色(CSSカラー文字列)です。
- 1件以上を設定してください(0件の場合、断面図が生成できません)。

## デプロイ(GitHub Pages)

`main` ブランチへのpushをトリガーに `.github/workflows/deploy.yml` が自動的に
テスト → ビルド → GitHub Pagesへのデプロイを行います。

初回のみ、GitHubリポジトリの Settings → Pages で Source を「GitHub Actions」に設定してください。

手動でデプロイする場合は `workflow_dispatch` からワークフローを実行するか、以下でビルド成果物を
確認できます。

```bash
npm run build
npm run preview
```

`vite.config.ts` の `base: "./"` により、相対パスでアセットを参照するためリポジトリ名に
依存せずどのGitHub Pagesパス構成でも動作します。
