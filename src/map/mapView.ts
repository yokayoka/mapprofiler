import L from "leaflet";
import { defaultTileLayerId } from "../config/datasets";
import type { TileLayerConfig } from "../types";
import { createGlueTileLayer } from "./glueTileLayer";
import {
  elevationChangeColorMapShader,
  elevationChangeLegendEntries,
} from "./elevationChangeShader";
import { currentLang, pick, t } from "../i18n/i18n";

/**
 * 地形変化量オーバーレイ(5m色別)のタイル配信元。標高差分値をRGBにエンコードしたPNGであり、
 * `elevationChangeColorMapShader` でクライアント側(WebGL)で色分け画像へ変換して表示する
 * (NotoLocshare `maff_elvchange3.html` と同じデータソース・変換方式)。
 */
const ELEVATION_CHANGE_TILE_URL =
  "https://forestgeo.info/opendata/17_ishikawa/noto/henka_2024/{z}/{x}/{y}.png";

/**
 * 能登飯田地質図(産総研シームレス地質図、5万分の1「珠洲岬-能登飯田」図幅)のWMTSタイル配信元。
 * URLのタイル座標順が {z}/{y}/{x} である点に注意(配信元WMTS仕様どおり)。
 */
const GEOLOGY_TILE_URL =
  "https://gbank.gsj.jp/geonavi/maptile/wmts/1.0.0/G50_10_003004006007suzumisaki-notoiida/default/EPSG900913/{z}/{y}/{x}.png";

/**
 * 地質構造ラスター(Φ・μ)のタイル配信元(yokayoka/geostat、GitHub Pages)。
 * 走向傾斜データのKriging補間から算出したΦ(地形面と地層面のなす角)・μ(地形走向と交線のなす角)を
 * 色分けしたPNGタイル(ネイティブズームは8〜15)。生成手順は G:\マイドライブ\IPU_Share\geostat を参照。
 */
const GEOSTAT_PHI_TILE_URL = "https://yokayoka.github.io/geostat/tiles/phi_deg/{z}/{x}/{y}.png";
const GEOSTAT_MU_TILE_URL = "https://yokayoka.github.io/geostat/tiles/mu_deg/{z}/{x}/{y}.png";

/** 地質構造ラスター(Φ・μ)の凡例画像(カラーバー)の配信元(yokayoka/geostat、GitHub Pages)。 */
const GEOSTAT_PHI_LEGEND_URL = "https://yokayoka.github.io/geostat/legend/phi_deg_legend.png";
const GEOSTAT_MU_LEGEND_URL = "https://yokayoka.github.io/geostat/legend/mu_deg_legend.png";

const DEFAULT_CENTER: L.LatLngExpression = [37.42449, 137.09087];
const DEFAULT_ZOOM = 11;

export interface MapViewHandles {
  map: L.Map;
  layersControl: L.Control.Layers;
  scaleControl: L.Control.Scale;
}

/**
 * Leaflet地図を初期化し、運用者が設定した背景タイル群(FR-001)をレイヤー切替コントロールで
 * 選択できるようにし、縮尺コントロール(FR-010)を追加する。タイル読み込みに失敗した場合は
 * フォールバック表示とし、アプリ全体は継続利用できる(Edge Cases, T033)。
 *
 * 背景タイルは運用者があらかじめ用意した候補(`tileLayers`。版によって異なる — 005)の中から選ぶ形式であり、
 * 任意URLを自由入力できるUIは提供しない(FR-015)。
 */
export function initMapView(containerId: string, tileLayers: TileLayerConfig[]): MapViewHandles {
  const map = L.map(containerId).setView(DEFAULT_CENTER, DEFAULT_ZOOM);

  const baseLayers: Record<string, L.TileLayer> = {};

  for (const option of tileLayers) {
    const layer = L.tileLayer(option.urlTemplate, {
      attribution: pick(option.attribution),
      maxZoom: option.maxZoom,
      // 地図PNGエクスポート(User Story 4)でタイル画像をcanvasに合成するためCORS属性を付与する。
      // 配信元がCORSを許可していない場合、地図PNGダウンロードは失敗する(research.md R5)。
      crossOrigin: true,
    });

    // 表示範囲の端など個別タイルの欠落は正常に起こりうるため、フォールバック通知は
    // 「現在の表示範囲で1枚も読み込めなかった」場合のみ出す(全滅時のみ、Edge Cases)。
    let successCount = 0;
    let errorCount = 0;
    layer.on("loading", () => {
      successCount = 0;
      errorCount = 0;
    });
    layer.on("tileload", () => {
      successCount++;
    });
    layer.on("tileerror", () => {
      errorCount++;
    });
    layer.on("load", () => {
      if (successCount === 0 && errorCount > 0) {
        showTileFallbackNotice(containerId);
      } else {
        hideTileFallbackNotice(containerId);
      }
    });

    baseLayers[pick(option.label)] = layer;
  }

  const defaultOption = tileLayers.find((o) => o.id === defaultTileLayerId) ?? tileLayers[0];
  baseLayers[pick(defaultOption.label)]?.addTo(map);

  const elevationChangeLayer = createGlueTileLayer(ELEVATION_CHANGE_TILE_URL, {
    attribution: t("elevationChangeAttribution"),
    maxZoom: 18,
    maxNativeZoom: 14,
    opacity: 0.7,
    fragmentShader: elevationChangeColorMapShader,
  });

  const geologyLayer = L.tileLayer(GEOLOGY_TILE_URL, {
    attribution: t("geologyAttribution"),
    maxZoom: 18,
    opacity: 0.7,
  });

  const geostatPhiLayer = L.tileLayer(GEOSTAT_PHI_TILE_URL, {
    attribution: t("geostatPhiAttribution"),
    minZoom: 8,
    maxNativeZoom: 15,
    maxZoom: 18,
    opacity: 0.5,
  });

  const geostatMuLayer = L.tileLayer(GEOSTAT_MU_TILE_URL, {
    attribution: t("geostatMuAttribution"),
    minZoom: 8,
    maxNativeZoom: 15,
    maxZoom: 18,
    opacity: 0.5,
  });

  const overlayLayers: Record<string, L.Layer> = {
    [t("elevationChangeLayerName")]: elevationChangeLayer,
    [t("geologyLayerName")]: geologyLayer,
    [t("geostatPhiLayerName")]: geostatPhiLayer,
    [t("geostatMuLayerName")]: geostatMuLayer,
  };

  const layersControl = L.control.layers(baseLayers, overlayLayers, { collapsed: true }).addTo(map);

  const elevationChangeLegendControl = createElevationChangeLegendControl();
  const geostatPhiLegendControl = createImageLegendControl(
    t("geostatPhiLayerName"),
    GEOSTAT_PHI_LEGEND_URL,
  );
  const geostatMuLegendControl = createImageLegendControl(
    t("geostatMuLayerName"),
    GEOSTAT_MU_LEGEND_URL,
  );
  const overlayLegendControls = new Map<L.Layer, L.Control>([
    [elevationChangeLayer, elevationChangeLegendControl],
    [geostatPhiLayer, geostatPhiLegendControl],
    [geostatMuLayer, geostatMuLegendControl],
  ]);
  map.on("overlayadd", (event: L.LayersControlEvent) => {
    overlayLegendControls.get(event.layer)?.addTo(map);
  });
  map.on("overlayremove", (event: L.LayersControlEvent) => {
    const control = overlayLegendControls.get(event.layer);
    if (control) {
      map.removeControl(control);
    }
  });

  map.on("baselayerchange", () => {
    hideTileFallbackNotice(containerId);
  });

  const scaleControl = L.control.scale({ metric: true, imperial: false }).addTo(map);

  return { map, layersControl, scaleControl };
}

function showTileFallbackNotice(containerId: string): void {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (container.querySelector(".tile-fallback-notice")) return;

  const notice = document.createElement("div");
  notice.className = "tile-fallback-notice";
  notice.setAttribute("role", "status");
  notice.textContent = t("tileFallbackNotice");
  container.appendChild(notice);
}

function hideTileFallbackNotice(containerId: string): void {
  const container = document.getElementById(containerId);
  container?.querySelector(".tile-fallback-notice")?.remove();
}

/** 数値の範囲区分を表示言語に応じたラベル文字列に整形する(例: ja "-70〜-65m" / en "-70 to -65 m")。 */
function formatElevationRangeLabel(low: number, high: number): string {
  return currentLang === "ja" ? `${low}〜${high}m` : `${low} to ${high} m`;
}

/** 地形変化量オーバーレイの表示中のみ地図に追加する凡例コントロール(色分け区分の一覧)。 */
function createElevationChangeLegendControl(): L.Control {
  const legend = new L.Control({ position: "bottomleft" });

  legend.onAdd = () => {
    const div = L.DomUtil.create("div", "legend elevation-change-legend");

    const title = document.createElement("div");
    title.className = "legend-title";
    title.textContent = t("elevationChangeLegendTitle");
    div.appendChild(title);

    for (const entry of elevationChangeLegendEntries) {
      const item = document.createElement("div");
      item.className = "legend-item";
      const swatch = document.createElement("i");
      swatch.style.background = entry.color;
      item.appendChild(swatch);
      item.appendChild(document.createTextNode(formatElevationRangeLabel(entry.low, entry.high)));
      div.appendChild(item);
    }

    return div;
  };

  return legend;
}

/** 凡例画像(カラーバー)を表示するコントロールを生成する(地質構造Φ・μオーバーレイの表示中のみ地図に追加)。 */
function createImageLegendControl(title: string, imageUrl: string): L.Control {
  const legend = new L.Control({ position: "bottomleft" });

  legend.onAdd = () => {
    const div = L.DomUtil.create("div", "legend image-legend");

    const titleEl = document.createElement("div");
    titleEl.className = "legend-title";
    titleEl.textContent = title;
    div.appendChild(titleEl);

    const img = document.createElement("img");
    img.src = imageUrl;
    img.alt = title;
    div.appendChild(img);

    return div;
  };

  return legend;
}
