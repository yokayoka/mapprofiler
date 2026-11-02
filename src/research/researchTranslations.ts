import { currentLang } from "../i18n/i18n";

/*
 * 研究版でのみ使う文言(specs/005 contracts/password-gate-ui.md)。共通の translations.ts に入れると
 * 公開版のバンドルにも含まれてしまうため、研究版からのみ読み込まれるこのモジュールに分けている。
 */
const ja = {
  title: "能登半島DEM断面図ビューア(研究版)",
  badge: "研究版",
  description: "この版は共同研究者向けです。共有されたパスワードを入力してください。",
  passwordLabel: "パスワード",
  openButton: "開く",
  checking: "確認しています…",
  wrongPassword: "パスワードが正しくありません。",
  loadFailed: "研究版の設定を読み込めませんでした。ページを再読み込みしてください。",
  licenseNotice:
    "豪雨後DEM(国土交通省北陸地方整備局提供)およびその派生物は、研究目的に限り利用を許諾されたデータです。再配布・公開はできません。",
};

type ResearchTextKey = keyof typeof ja;

const en: Record<ResearchTextKey, string> = {
  title: "Noto Peninsula DEM Cross-Section Viewer (Research Edition)",
  badge: "Research Edition",
  description: "This edition is for research collaborators. Enter the shared password.",
  passwordLabel: "Password",
  openButton: "Open",
  checking: "Checking…",
  wrongPassword: "Incorrect password.",
  loadFailed: "Could not load the research configuration. Please reload the page.",
  licenseNotice:
    "The post-rainfall DEM (provided by the Hokuriku Regional Development Bureau, MLIT Japan) and its derivatives are licensed for research use only. Redistribution or publication is not permitted.",
};

export function researchText(key: ResearchTextKey): string {
  return (currentLang === "ja" ? ja : en)[key];
}
