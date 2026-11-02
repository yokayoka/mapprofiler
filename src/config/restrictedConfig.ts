import type {
  DemDatasetConfig,
  EditionConfig,
  LocalizedText,
  RestrictedConfig,
  TileLayerConfig,
} from "../types";

/*
 * 研究限定データ設定の検証・結合(005-public-and-protected-editions)。ビルド時(vite.config.ts での
 * 暗号化前)と実行時(ブラウザでの復号後)の両方から使うため、`import.meta.env` 等の環境依存を持たない。
 */

function fail(message: string): never {
  throw new Error(`研究限定データ設定が不正です: ${message}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(obj: Record<string, unknown>, key: string, where: string): string {
  const value = obj[key];
  if (typeof value !== "string" || value === "") fail(`${where}.${key} は空でない文字列が必要です`);
  return value;
}

function requireLocalizedText(
  obj: Record<string, unknown>,
  key: string,
  where: string,
): LocalizedText {
  const value = obj[key];
  if (!isRecord(value)) fail(`${where}.${key} は {ja, en} が必要です`);
  return {
    ja: requireString(value, "ja", `${where}.${key}`),
    en: requireString(value, "en", `${where}.${key}`),
  };
}

/** 配信URLは https のみ(ローカル開発の http://localhost は許容)。 */
function requireUrl(obj: Record<string, unknown>, key: string, where: string): string {
  const url = requireString(obj, key, where);
  if (!url.startsWith("https://") && !/^http:\/\/localhost[:/]/.test(url)) {
    fail(`${where}.${key} は https:// で始まる必要があります`);
  }
  return url;
}

function parseDemDataset(value: unknown, where: string): DemDatasetConfig {
  if (!isRecord(value)) fail(`${where} はオブジェクトが必要です`);
  if (value.crs !== "EPSG:6675") fail(`${where}.crs は "EPSG:6675" が必要です`);
  const resolutionM = value.resolutionM;
  if (typeof resolutionM !== "number" || !(resolutionM > 0)) {
    fail(`${where}.resolutionM は正の数値が必要です`);
  }
  return {
    id: requireString(value, "id", where),
    label: requireLocalizedText(value, "label", where),
    cogUrl: requireUrl(value, "cogUrl", where),
    crs: "EPSG:6675",
    resolutionM,
    color: requireString(value, "color", where),
  };
}

function parseTileLayer(value: unknown, where: string): TileLayerConfig {
  if (!isRecord(value)) fail(`${where} はオブジェクトが必要です`);
  const maxZoom = value.maxZoom;
  if (typeof maxZoom !== "number" || !Number.isInteger(maxZoom) || maxZoom <= 0) {
    fail(`${where}.maxZoom は正の整数が必要です`);
  }
  return {
    id: requireString(value, "id", where),
    label: requireLocalizedText(value, "label", where),
    urlTemplate: requireUrl(value, "urlTemplate", where),
    attribution: requireLocalizedText(value, "attribution", where),
    maxZoom,
  };
}

/**
 * 研究限定データ設定(平文JSON)を検証して取り出す(specs/005 data-model.md)。
 * ビルド時(暗号化前)と実行時(復号後)の両方で使う。不正な場合は理由を含むErrorを投げる。
 */
export function parseRestrictedConfig(json: string): RestrictedConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    fail("JSONとして解析できません");
  }
  if (!isRecord(raw)) fail("最上位はオブジェクトが必要です");
  if (raw.version !== 1) fail("version は 1 が必要です");
  if (!Array.isArray(raw.demDatasets)) fail("demDatasets は配列が必要です");
  if (!Array.isArray(raw.tileLayers)) fail("tileLayers は配列が必要です");

  return {
    version: 1,
    demDatasets: raw.demDatasets.map((d, i) => parseDemDataset(d, `demDatasets[${i}]`)),
    tileLayers: raw.tileLayers.map((l, i) => parseTileLayer(l, `tileLayers[${i}]`)),
  };
}

function assertNoDuplicateIds(items: { id: string }[], kind: string): void {
  const seen = new Set<string>();
  for (const { id } of items) {
    if (seen.has(id)) throw new Error(`${kind} の id "${id}" が重複しています`);
    seen.add(id);
  }
}

/**
 * 公開データの構成に研究限定データを結合する。並びは「公開の後に研究限定」とし、断面図の凡例が
 * 時系列(地震前 → 地震後・豪雨前 → 豪雨後)になるようにする。idの重複は取り違えを防ぐためエラー。
 */
export function mergeEditionConfig(
  base: EditionConfig,
  restricted: RestrictedConfig,
): EditionConfig {
  const merged: EditionConfig = {
    demDatasets: [...base.demDatasets, ...restricted.demDatasets],
    tileLayers: [...base.tileLayers, ...restricted.tileLayers],
  };
  assertNoDuplicateIds(merged.demDatasets, "demDatasets");
  assertNoDuplicateIds(merged.tileLayers, "tileLayers");
  return merged;
}
