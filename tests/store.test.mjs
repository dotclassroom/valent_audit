import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";

import { decryptSecret, encryptSecret } from "../netlify/shared/secrets.mjs";
import { slugFor } from "../netlify/shared/store.mjs";

const key = randomBytes(32).toString("base64");
const getEnv = (name) => (name === "TOKEN_ENCRYPTION_KEY" ? key : undefined);

test("a stored token decrypts back to the original and never contains it", () => {
  const stored = encryptSecret("1//refresh-token-value", getEnv);
  assert.ok(!stored.includes("refresh-token-value"));
  assert.equal(decryptSecret(stored, getEnv), "1//refresh-token-value");
});

test("a token encrypted with another key can't be read", () => {
  const stored = encryptSecret("secret", getEnv);
  const otherKey = randomBytes(32).toString("base64");
  assert.throws(() => decryptSecret(stored, () => otherKey));
});

test("a missing or short encryption key gives a clear error", () => {
  assert.throws(() => encryptSecret("x", () => undefined), /TOKEN_ENCRYPTION_KEY is not set/);
  assert.throws(() => encryptSecret("x", () => "c2hvcnQ="), /32 bytes/);
});

test("client slugs come from the domain", () => {
  assert.equal(slugFor("zahidcat.com"), "zahidcat-com");
  assert.equal(slugFor("example-machinery.test"), "example-machinery-test");
  assert.equal(slugFor(null), "client");
});
