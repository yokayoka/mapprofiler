/** 日本語・英語の2言語対応テキスト(FOSS4G Hiroshima 2026向けの英語表示対応)。 */
export interface LocalizedText {
  ja: string;
  en: string;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface XY {
  x: number;
  y: number;
}

export interface TransectLine {
  startLatLng: LatLng;
  endLatLng: LatLng;
  startXY: XY;
  endXY: XY;
  samplingIntervalM: number;
}

export interface DemDatasetConfig {
  id: string;
  label: LocalizedText;
  cogUrl: string;
  crs: "EPSG:6675";
  resolutionM: number;
  color: string;
}

export interface ProfilePoint {
  distanceM: number;
  elevationByDataset: Record<string, number | null>;
}

export interface CrossSectionProfile {
  line: TransectLine;
  points: ProfilePoint[];
  datasets: DemDatasetConfig[];
  visibleDatasetIds: Set<string>;
  generatedAt: Date;
}

/** ユーザーが断面図の系列ごとに変更できる表示スタイル(線の色・太さ)。 */
export interface DatasetLineStyle {
  color: string;
  lineWidthPx: number;
}

/**
 * 隆起補正の設定(003-uplift-correction)。断面(測線)ごとにユーザーが入力する単一の値で、
 * 測線内では隆起量が一定であるとみなす簡易モデル(spec.md Assumptions)。
 * `baseDatasetId` の標高値に `upliftM` を加算した仮想系列を断面図に追加表示する際に用いる。
 */
export interface UpliftCorrectionSettings {
  baseDatasetId: string;
  upliftM: number;
  enabled: boolean;
}

export interface TileLayerConfig {
  id: string;
  label: LocalizedText;
  urlTemplate: string;
  attribution: LocalizedText;
  maxZoom: number;
}

/**
 * アプリ起動時に渡すデータセット構成(005-public-and-protected-editions)。公開版は公開データのみ、
 * 研究版は公開データに研究限定データ(豪雨後DEM等)を結合したものになる。
 */
export interface EditionConfig {
  demDatasets: DemDatasetConfig[];
  tileLayers: TileLayerConfig[];
}

/**
 * 研究限定データ設定(平文)。運用者の手元とGitHub Actions Secretsにのみ存在し、研究版には
 * パスワードで暗号化した形でのみ同梱する(specs/005 contracts/restricted-config.md)。
 */
export interface RestrictedConfig extends EditionConfig {
  version: 1;
}

/** 研究限定データ設定の暗号化ファイル(`restricted.enc.json`)の形式。 */
export interface EncryptedEnvelope {
  format: "mapprofiler-restricted";
  version: 1;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  cipher: { name: "AES-GCM"; iv: string };
  ciphertext: string;
}
