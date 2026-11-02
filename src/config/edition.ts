import type { EditionConfig } from "../types";
import { demDatasets, tileLayers } from "./datasets";

/**
 * 版(エディション)の判定(005-public-and-protected-editions)。`vite --mode research` のときだけ
 * `.env.research` の `VITE_EDITION=research` が読み込まれ研究版になる。既定は公開版(FR-016)。
 * Viteがビルド時にこの式を文字列リテラルへ置換するため、公開版では研究版の分岐が除去される。
 */
export const EDITION: "public" | "research" =
  import.meta.env.VITE_EDITION === "research" ? "research" : "public";

/** 公開データ(地震前・地震後DEM等)のみの構成。 */
export const publicEditionConfig: EditionConfig = { demDatasets, tileLayers };
