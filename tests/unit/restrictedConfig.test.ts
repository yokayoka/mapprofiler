import { describe, expect, it } from "vitest";
import { mergeEditionConfig, parseRestrictedConfig } from "../../src/config/restrictedConfig";
import type { EditionConfig } from "../../src/types";

const validDem = {
  id: "restricted-dem",
  label: { ja: "限定DEM", en: "Restricted DEM" },
  cogUrl: "https://example.com/secret/dem.tif",
  crs: "EPSG:6675",
  resolutionM: 1,
  color: "#55A868",
};

const validTile = {
  id: "restricted-tile",
  label: { ja: "限定タイル", en: "Restricted tiles" },
  urlTemplate: "https://example.com/secret/tiles/{z}/{x}/{y}.webp",
  attribution: { ja: "出典: テスト", en: "Source: test" },
  maxZoom: 18,
};

function configJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: 1,
    demDatasets: [validDem],
    tileLayers: [validTile],
    ...overrides,
  });
}

const base: EditionConfig = {
  demDatasets: [
    { ...validDem, id: "pre-earthquake", cogUrl: "https://example.com/pre.tif" },
    { ...validDem, id: "post-earthquake", cogUrl: "https://example.com/post.tif" },
  ] as EditionConfig["demDatasets"],
  tileLayers: [{ ...validTile, id: "gsi-standard" }],
};

describe("parseRestrictedConfig", () => {
  it("正しい設定を解析できる", () => {
    const config = parseRestrictedConfig(configJson());
    expect(config.version).toBe(1);
    expect(config.demDatasets).toEqual([validDem]);
    expect(config.tileLayers).toEqual([validTile]);
  });

  it("空配列を許容する", () => {
    const config = parseRestrictedConfig(configJson({ demDatasets: [], tileLayers: [] }));
    expect(config.demDatasets).toEqual([]);
    expect(config.tileLayers).toEqual([]);
  });

  it("ローカル開発用の http://localhost を許容する", () => {
    const dem = { ...validDem, cogUrl: "http://localhost:8787/dem.tif" };
    expect(parseRestrictedConfig(configJson({ demDatasets: [dem] })).demDatasets[0].cogUrl).toBe(
      "http://localhost:8787/dem.tif",
    );
  });

  it.each([
    ["JSONでない", "not json"],
    ["version不一致", configJson({ version: 2 })],
    ["demDatasetsが配列でない", configJson({ demDatasets: {} })],
    ["tileLayersが無い", JSON.stringify({ version: 1, demDatasets: [] })],
    ["id欠落", configJson({ demDatasets: [{ ...validDem, id: undefined }] })],
    ["labelのen欠落", configJson({ demDatasets: [{ ...validDem, label: { ja: "x" } }] })],
    [
      "http URL",
      configJson({ demDatasets: [{ ...validDem, cogUrl: "http://example.com/a.tif" }] }),
    ],
    ["crs不正", configJson({ demDatasets: [{ ...validDem, crs: "EPSG:4326" }] })],
    ["resolutionMが0", configJson({ demDatasets: [{ ...validDem, resolutionM: 0 }] })],
    ["maxZoomが小数", configJson({ tileLayers: [{ ...validTile, maxZoom: 1.5 }] })],
    ["attribution欠落", configJson({ tileLayers: [{ ...validTile, attribution: undefined }] })],
  ])("不正な設定はエラー: %s", (_name, json) => {
    expect(() => parseRestrictedConfig(json)).toThrow(/研究限定データ設定が不正です/);
  });
});

describe("mergeEditionConfig", () => {
  it("公開データの後に研究限定データを並べる", () => {
    const merged = mergeEditionConfig(base, parseRestrictedConfig(configJson()));
    expect(merged.demDatasets.map((d) => d.id)).toEqual([
      "pre-earthquake",
      "post-earthquake",
      "restricted-dem",
    ]);
    expect(merged.tileLayers.map((l) => l.id)).toEqual(["gsi-standard", "restricted-tile"]);
  });

  it("元の構成を変更しない", () => {
    mergeEditionConfig(base, parseRestrictedConfig(configJson()));
    expect(base.demDatasets).toHaveLength(2);
    expect(base.tileLayers).toHaveLength(1);
  });

  it("idが公開データと重複するとエラー", () => {
    const restricted = parseRestrictedConfig(
      configJson({ demDatasets: [{ ...validDem, id: "pre-earthquake" }] }),
    );
    expect(() => mergeEditionConfig(base, restricted)).toThrow(/pre-earthquake/);
  });
});
