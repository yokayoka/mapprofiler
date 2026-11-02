import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { parseRestrictedConfig } from "./src/config/restrictedConfig";
import { encryptRestrictedConfig } from "./src/research/restrictedConfigCrypto";

const ENCRYPTED_FILE_NAME = "restricted.enc.json";
const DEFAULT_RESTRICTED_CONFIG_PATH = "restricted.config.local.json";

/**
 * 研究版(`--mode research`)専用プラグイン(005-public-and-protected-editions, research.md R4)。
 * 研究限定データ設定(平文)をパスワードで暗号化した `restricted.enc.json` を、ビルド時は成果物に出力し、
 * 開発サーバーでは同じパスで返す。研究版のページには検索エンジン除けの meta を付ける(FR-008)。
 *
 * パスワード・研究限定データ設定は `VITE_` 接頭辞なしの変数で受け取る(クライアントに埋め込まれない):
 * - RESEARCH_PASSWORD
 * - RESTRICTED_CONFIG_JSON(CI用、JSON文字列)または RESTRICTED_CONFIG_PATH(既定 restricted.config.local.json)
 */
function researchEditionPlugin(env: Record<string, string>): Plugin {
  const readPlaintext = (): string => {
    const password = env.RESEARCH_PASSWORD ?? "";
    if (password === "") {
      throw new Error(
        "研究版のビルドには RESEARCH_PASSWORD が必要です(.env.research.local またはCIのSecretsで設定)",
      );
    }
    let json = env.RESTRICTED_CONFIG_JSON ?? "";
    if (json === "") {
      const path = resolve(env.RESTRICTED_CONFIG_PATH || DEFAULT_RESTRICTED_CONFIG_PATH);
      try {
        json = readFileSync(path, "utf-8");
      } catch {
        throw new Error(
          `研究版のビルドには研究限定データ設定が必要です(RESTRICTED_CONFIG_JSON または ${path})`,
        );
      }
    }
    // 暗号化前に検証し、不正な設定を研究版に同梱しない。
    parseRestrictedConfig(json);
    return json;
  };

  const encrypt = async (): Promise<string> => {
    const envelope = await encryptRestrictedConfig(readPlaintext(), env.RESEARCH_PASSWORD);
    return JSON.stringify(envelope);
  };

  let encrypted: string | null = null;

  return {
    name: "mapprofiler-research-edition",
    async buildStart() {
      encrypted = await encrypt();
    },
    generateBundle() {
      if (encrypted === null) throw new Error("研究限定データ設定の暗号化に失敗しました");
      this.emitFile({ type: "asset", fileName: ENCRYPTED_FILE_NAME, source: encrypted });
    },
    configureServer(server) {
      server.middlewares.use(`/${ENCRYPTED_FILE_NAME}`, (_req, res, next) => {
        encrypt()
          .then((body) => {
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Cache-Control", "no-store");
            res.end(body);
          })
          .catch(next);
      });
    },
    transformIndexHtml() {
      return [
        {
          tag: "meta",
          attrs: { name: "robots", content: "noindex, nofollow" },
          injectTo: "head",
        },
      ];
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "research" ? [researchEditionPlugin(loadEnv(mode, process.cwd(), ""))] : [],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
}));
