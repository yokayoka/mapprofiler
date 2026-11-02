import { describe, expect, it } from "vitest";
import {
  decryptRestrictedConfig,
  encryptRestrictedConfig,
  InvalidEnvelopeError,
  PBKDF2_ITERATIONS,
  WrongPasswordError,
} from "../../src/research/restrictedConfigCrypto";

// テストでは鍵導出の反復回数を下げて高速化する(本番は PBKDF2_ITERATIONS)。
const FAST = { iterations: 1000 };
const PLAINTEXT = JSON.stringify({ version: 1, note: "豪雨後 secret https://example.com/x.tif" });

describe("restrictedConfigCrypto", () => {
  it("暗号化して同じパスワードで復号すると元に戻る(日本語を含む)", async () => {
    const envelope = await encryptRestrictedConfig(PLAINTEXT, "correct horse", FAST);
    await expect(decryptRestrictedConfig(envelope, "correct horse")).resolves.toBe(PLAINTEXT);
  });

  it("JSON経由(ファイルとして配信)でも復号できる", async () => {
    const envelope = await encryptRestrictedConfig(PLAINTEXT, "pw", FAST);
    const roundTripped = JSON.parse(JSON.stringify(envelope));
    await expect(decryptRestrictedConfig(roundTripped, "pw")).resolves.toBe(PLAINTEXT);
  });

  it("暗号文に平文が含まれない", async () => {
    const envelope = await encryptRestrictedConfig(PLAINTEXT, "pw", FAST);
    expect(JSON.stringify(envelope)).not.toContain("example.com");
  });

  it("誤ったパスワードでは WrongPasswordError", async () => {
    const envelope = await encryptRestrictedConfig(PLAINTEXT, "correct horse", FAST);
    await expect(decryptRestrictedConfig(envelope, "wrong horse")).rejects.toBeInstanceOf(
      WrongPasswordError,
    );
  });

  it("暗号文が改ざんされていれば WrongPasswordError(認証タグで検出)", async () => {
    const envelope = await encryptRestrictedConfig(PLAINTEXT, "pw", FAST);
    const bytes = Uint8Array.from(atob(envelope.ciphertext), (c) => c.charCodeAt(0));
    bytes[0] ^= 0xff;
    const tampered = { ...envelope, ciphertext: btoa(String.fromCharCode(...bytes)) };
    await expect(decryptRestrictedConfig(tampered, "pw")).rejects.toBeInstanceOf(
      WrongPasswordError,
    );
  });

  it("呼び出しごとに salt・iv・暗号文が異なる", async () => {
    const a = await encryptRestrictedConfig(PLAINTEXT, "pw", FAST);
    const b = await encryptRestrictedConfig(PLAINTEXT, "pw", FAST);
    expect(a.kdf.salt).not.toBe(b.kdf.salt);
    expect(a.cipher.iv).not.toBe(b.cipher.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });

  it("既定の反復回数は600000", async () => {
    expect(PBKDF2_ITERATIONS).toBe(600_000);
  });

  it("空のパスワードでは暗号化しない", async () => {
    await expect(encryptRestrictedConfig(PLAINTEXT, "", FAST)).rejects.toThrow();
  });

  it.each([
    ["null", () => null],
    ["format不一致", (e: Record<string, unknown>) => ({ ...e, format: "other" })],
    ["version不一致", (e: Record<string, unknown>) => ({ ...e, version: 2 })],
    [
      "鍵導出方式不一致",
      (e: Record<string, unknown>) => ({ ...e, kdf: { ...(e.kdf as object), hash: "SHA-1" } }),
    ],
    [
      "暗号方式不一致",
      (e: Record<string, unknown>) => ({ ...e, cipher: { name: "AES-CBC", iv: "" } }),
    ],
    ["base64破損", (e: Record<string, unknown>) => ({ ...e, ciphertext: "***" })],
    ["ciphertext欠落", (e: Record<string, unknown>) => ({ ...e, ciphertext: undefined })],
  ])("形式不正は InvalidEnvelopeError: %s", async (_name, mutate) => {
    const envelope = await encryptRestrictedConfig(PLAINTEXT, "pw", FAST);
    const broken = mutate(envelope as unknown as Record<string, unknown>);
    await expect(decryptRestrictedConfig(broken, "pw")).rejects.toBeInstanceOf(
      InvalidEnvelopeError,
    );
  });
});
