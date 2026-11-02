import type { EncryptedEnvelope } from "../types";

/*
 * 研究限定データ設定の暗号化・復号(005-public-and-protected-editions, research.md R2)。
 * PBKDF2-HMAC-SHA256 で鍵を導出し AES-256-GCM で暗号化する。`globalThis.crypto.subtle` のみを使うため、
 * ビルド時(Node.js 20+、vite.config.ts)と実行時(ブラウザ)で同じコードが動く。
 */

/** OWASP Password Storage Cheat Sheet(2023)の PBKDF2-HMAC-SHA256 推奨値。 */
export const PBKDF2_ITERATIONS = 600_000;

const FORMAT = "mapprofiler-restricted";
const SALT_BYTES = 16;
const IV_BYTES = 12;

/** パスワードが一致しない(AES-GCM の認証に失敗した)。 */
export class WrongPasswordError extends Error {
  constructor() {
    super("パスワードが正しくありません");
    this.name = "WrongPasswordError";
  }
}

/** 暗号化ファイルの形式が想定と異なる。 */
export class InvalidEnvelopeError extends Error {
  constructor(message: string) {
    super(`暗号化ファイルの形式が不正です: ${message}`);
    this.name = "InvalidEnvelopeError";
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string, field: string): Uint8Array<ArrayBuffer> {
  let binary: string;
  try {
    binary = atob(text);
  } catch {
    throw new InvalidEnvelopeError(`${field} がbase64として解釈できません`);
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<CryptoKey> {
  const subtle = globalThis.crypto.subtle;
  const baseKey = await subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/**
 * 平文(研究限定データ設定のJSON)をパスワードで暗号化する。salt・iv は呼び出しごとに乱数で生成する。
 * `options.iterations` はテスト高速化用で、本番は既定値を使うこと。
 */
export async function encryptRestrictedConfig(
  plaintextJson: string,
  password: string,
  options: { iterations?: number } = {},
): Promise<EncryptedEnvelope> {
  if (password === "") throw new Error("パスワードが空です");
  const iterations = options.iterations ?? PBKDF2_ITERATIONS;
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(password, salt, iterations);
  const ciphertext = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plaintextJson),
  );
  return {
    format: FORMAT,
    version: 1,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations, salt: toBase64(salt) },
    cipher: { name: "AES-GCM", iv: toBase64(iv) },
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  };
}

function validateEnvelope(value: unknown): EncryptedEnvelope {
  const v = value as Partial<EncryptedEnvelope> | null;
  if (typeof v !== "object" || v === null)
    throw new InvalidEnvelopeError("オブジェクトではありません");
  if (v.format !== FORMAT) throw new InvalidEnvelopeError("format が一致しません");
  if (v.version !== 1) throw new InvalidEnvelopeError("version が一致しません");
  const { kdf, cipher } = v;
  if (kdf?.name !== "PBKDF2" || kdf.hash !== "SHA-256") {
    throw new InvalidEnvelopeError("鍵導出方式が一致しません");
  }
  if (!Number.isInteger(kdf.iterations) || kdf.iterations <= 0) {
    throw new InvalidEnvelopeError("反復回数が不正です");
  }
  if (cipher?.name !== "AES-GCM") throw new InvalidEnvelopeError("暗号方式が一致しません");
  if (typeof kdf.salt !== "string" || typeof cipher.iv !== "string") {
    throw new InvalidEnvelopeError("salt または iv がありません");
  }
  if (typeof v.ciphertext !== "string") throw new InvalidEnvelopeError("ciphertext がありません");
  return v as EncryptedEnvelope;
}

/**
 * 暗号化ファイルを復号して平文(JSON文字列)を返す。パスワード不一致は `WrongPasswordError`、
 * 形式不正は `InvalidEnvelopeError` を投げる。
 */
export async function decryptRestrictedConfig(
  envelope: unknown,
  password: string,
): Promise<string> {
  const { kdf, cipher, ciphertext } = validateEnvelope(envelope);
  const salt = fromBase64(kdf.salt, "salt");
  const iv = fromBase64(cipher.iv, "iv");
  const data = fromBase64(ciphertext, "ciphertext");
  if (iv.length !== IV_BYTES) throw new InvalidEnvelopeError("iv の長さが不正です");

  const key = await deriveKey(password, salt, kdf.iterations);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await globalThis.crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
  } catch {
    throw new WrongPasswordError();
  }
  return new TextDecoder().decode(plaintext);
}
