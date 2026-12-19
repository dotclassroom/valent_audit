// Encrypts connection tokens (such as a Google refresh token) before they are
// stored, so a copy of the database alone can't be used to read client data.
//
// AES-256-GCM with a 32-byte key in TOKEN_ENCRYPTION_KEY (base64). Generate one with:
//   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
// Changing the key makes stored tokens unreadable, so each client would need
// to sign in again.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = "v1";

function keyFrom(getEnv) {
  const raw = getEnv("TOKEN_ENCRYPTION_KEY");
  if (!raw) throw new Error("TOKEN_ENCRYPTION_KEY is not set, so connection tokens can't be stored safely.");
  const key = Buffer.from(raw.trim(), "base64");
  if (key.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded.");
  return key;
}

function defaultGetEnv(name) {
  return globalThis.Netlify?.env?.get(name) ?? globalThis.process?.env?.[name];
}

export function encryptSecret(plaintext, getEnv = defaultGetEnv) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(getEnv), iv);
  const body = Buffer.concat([cipher.update(String(plaintext), "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(".");
}

export function decryptSecret(stored, getEnv = defaultGetEnv) {
  const [version, iv, tag, body] = String(stored).split(".");
  if (version !== VERSION || !iv || !tag || !body) throw new Error("A stored connection token is in an unknown format.");
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(getEnv), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
}
