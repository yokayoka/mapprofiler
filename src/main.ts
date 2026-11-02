import "leaflet/dist/leaflet.css";
import "./style.css";
import { startApp } from "./app";
import { EDITION, publicEditionConfig } from "./config/edition";

/*
 * 版(005-public-and-protected-editions)に応じて起動する。研究版はパスワードで研究限定データ設定を
 * 復号してから、公開データに結合して起動する。`EDITION` はビルド時に定数へ置換されるため、公開版の
 * バンドルには研究版のモジュール(パスワード入力画面・復号処理・研究版の文言)が含まれない。
 */
if (EDITION === "research") {
  void (async () => {
    const [{ unlockRestrictedConfig }, { researchText }, { mergeEditionConfig }] =
      await Promise.all([
        import("./research/passwordGate"),
        import("./research/researchTranslations"),
        import("./config/restrictedConfig"),
      ]);
    const restricted = await unlockRestrictedConfig();
    startApp(mergeEditionConfig(publicEditionConfig, restricted), {
      title: researchText("title"),
      badge: researchText("badge"),
      licenseNotice: researchText("licenseNotice"),
    });
  })();
} else {
  startApp(publicEditionConfig);
}
