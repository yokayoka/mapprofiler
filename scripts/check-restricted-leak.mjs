#!/usr/bin/env node
/* global process, console */
/**
 * 誤公開検査(005-public-and-protected-editions, contracts/build-and-deploy.md)。
 *
 * ビルド成果物(既定 dist/)の全ファイルを走査し、研究限定データ(豪雨後DEM・豪雨後CS立体図)の所在や
 * パスワードが平文で含まれていればデプロイを止める。研究版の restricted.enc.json は暗号文なので、
 * 平文の禁止語が見つかればそれ自体が暗号化漏れを意味する。
 *
 * 禁止語:
 * - 固定: 研究限定データの旧ファイル名・タイルパス(リポジトリに書いてよい名称)
 * - 秘密由来: RESTRICTED_CONFIG_JSON(無ければ RESTRICTED_CONFIG_PATH、既定 restricted.config.local.json)
 *   内の全URLと32桁16進プレフィックス、RESEARCH_PASSWORD(無ければ .env.research.local から読む)
 *
 * 終了コード: 0 違反なし / 1 違反あり / 2 対象ディレクトリなし。秘密そのものは出力しない。
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const FIXED_FORBIDDEN = ["afstdem", "csmap-afstorm"];

function readEnvFile(path) {
  if (!existsSync(path)) return {};
  const env = {};
  for (const line of readFileSync(path, "utf-8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return env;
}

function collectSecretTerms() {
  const localEnv = readEnvFile(".env.research.local");
  const get = (name) => process.env[name] || localEnv[name] || "";
  const terms = [];

  let configJson = get("RESTRICTED_CONFIG_JSON");
  if (configJson === "") {
    const path = resolve(get("RESTRICTED_CONFIG_PATH") || "restricted.config.local.json");
    if (existsSync(path)) configJson = readFileSync(path, "utf-8");
  }
  if (configJson !== "") {
    for (const url of configJson.match(/https?:\/\/[^\s"'\\]+/g) ?? []) {
      // `{z}/{x}/{y}` を含むURLテンプレートは、成果物に現れうる固定部分(テンプレート前)で照合する。
      terms.push({ kind: "研究限定データのURL", value: url.split("{")[0] });
    }
    for (const prefix of configJson.match(/\b[0-9a-f]{32}\b/g) ?? []) {
      terms.push({ kind: "研究限定データのURLプレフィックス", value: prefix });
    }
  }

  const password = get("RESEARCH_PASSWORD");
  if (password !== "") terms.push({ kind: "研究版パスワード", value: password });
  return terms;
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}

const target = process.argv[2] ?? "dist";
if (!existsSync(target) || !statSync(target).isDirectory()) {
  console.error(`check-restricted-leak: 対象ディレクトリがありません: ${target}`);
  process.exit(2);
}

const terms = [
  ...FIXED_FORBIDDEN.map((value) => ({ kind: `固定禁止語 "${value}"`, value })),
  ...collectSecretTerms(),
];

let violations = 0;
let files = 0;
for (const path of walk(target)) {
  files++;
  const content = readFileSync(path).toString("utf-8");
  for (const { kind, value } of terms) {
    if (value !== "" && content.includes(value)) {
      console.error(`LEAK: ${path}: ${kind}`);
      violations++;
    }
  }
}

if (violations > 0) {
  console.error(
    `check-restricted-leak: ${violations} 件の誤公開の疑いがあります。デプロイを中止してください。`,
  );
  process.exit(1);
}
console.log(`check-restricted-leak: OK (${files} files, ${terms.length} terms)`);
