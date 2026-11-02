import { parseRestrictedConfig } from "../config/restrictedConfig";
import { currentLang, switchLang, t } from "../i18n/i18n";
import type { RestrictedConfig } from "../types";
import { decryptRestrictedConfig, WrongPasswordError } from "./restrictedConfigCrypto";
import { researchText } from "./researchTranslations";

/**
 * 復号済みの研究限定データ設定を同じタブの再読み込みで再利用するためのキー(FR-007)。
 * sessionStorage はタブを閉じると消える。パスワード自体は保存しない。
 */
const SESSION_KEY = "mapprofiler-restricted-config";
const ENCRYPTED_FILE_URL = "./restricted.enc.json";

function loadFromSession(): RestrictedConfig | null {
  try {
    const saved = window.sessionStorage.getItem(SESSION_KEY);
    if (saved === null) return null;
    try {
      return parseRestrictedConfig(saved);
    } catch {
      window.sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
  } catch {
    return null;
  }
}

function saveToSession(json: string): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, json);
  } catch {
    // sessionStorage が使えない環境では毎回パスワード入力を求める。
  }
}

/**
 * 研究版の起動前に研究限定データ設定を得る(005-public-and-protected-editions)。同じタブで既に
 * 解除済みならそれを返し、そうでなければパスワード入力画面を `#app` に表示し、正しいパスワードで
 * `restricted.enc.json` を復号できた時点で画面を消して返す。
 */
export async function unlockRestrictedConfig(): Promise<RestrictedConfig> {
  const saved = loadFromSession();
  if (saved) return saved;

  document.documentElement.lang = currentLang;
  document.title = researchText("title");

  const app = document.querySelector<HTMLDivElement>("#app")!;
  app.innerHTML = `
    <div class="password-gate">
      <form class="password-gate-form" novalidate>
        <h1>${researchText("title")}</h1>
        <p>${researchText("description")}</p>
        <label for="research-password">${researchText("passwordLabel")}</label>
        <input id="research-password" type="password" autocomplete="current-password" required />
        <button type="submit">${researchText("openButton")}</button>
        <p class="field-error" role="alert" hidden></p>
        <p class="research-notice">${researchText("licenseNotice")}</p>
        <button type="button" class="lang-switch-btn">${t("langSwitchLabel")}</button>
      </form>
    </div>
  `;

  const form = app.querySelector<HTMLFormElement>(".password-gate-form")!;
  const input = form.querySelector<HTMLInputElement>("#research-password")!;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const error = form.querySelector<HTMLParagraphElement>(".field-error")!;
  form.querySelector<HTMLButtonElement>(".lang-switch-btn")!.addEventListener("click", () => {
    switchLang(currentLang === "ja" ? "en" : "ja");
  });
  input.focus();

  const envelopePromise: Promise<unknown> = fetch(ENCRYPTED_FILE_URL, { cache: "no-store" }).then(
    (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
  );
  // 入力前に取得失敗しても未処理のPromise拒否として報告されないようにする(送信時に改めて扱う)。
  envelopePromise.catch(() => undefined);

  return new Promise((resolveConfig) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const password = input.value;
      if (password === "") return;

      error.hidden = true;
      input.disabled = true;
      submit.disabled = true;
      submit.textContent = researchText("checking");

      envelopePromise
        .then((envelope) => decryptRestrictedConfig(envelope, password))
        .then((json) => {
          const config = parseRestrictedConfig(json);
          saveToSession(json);
          app.innerHTML = "";
          resolveConfig(config);
        })
        .catch((err: unknown) => {
          const wrongPassword = err instanceof WrongPasswordError;
          error.textContent = researchText(wrongPassword ? "wrongPassword" : "loadFailed");
          error.hidden = false;
          input.disabled = false;
          submit.disabled = false;
          submit.textContent = researchText("openButton");
          input.value = "";
          input.focus();
        });
    });
  });
}
