// Single-password session handling, shared by the edge gate and the functions.
// Uses only Web Crypto so it runs in both Deno (edge) and Node (functions).
//
// A session cookie is "<expiry>.<signature>", where the signature is an
// HMAC-SHA256 of the expiry keyed with the dashboard password. Changing the
// password therefore signs everyone out.

export const COOKIE_NAME = "va_session";
export const SESSION_SECONDS = 60 * 60 * 24 * 30; // 30 days

const encoder = new TextEncoder();

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toBase64Url(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

// Compares two strings without returning early on the first difference.
function sameString(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function passwordMatches(input, expected) {
  if (!expected || typeof input !== "string") return false;
  // Hash both sides first so the comparison takes the same time whatever the input length.
  const [a, b] = await Promise.all([hmac("va-password-check", input), hmac("va-password-check", expected)]);
  return sameString(a, b);
}

export async function createSessionToken(secret, nowMs = Date.now()) {
  const expiry = Math.floor(nowMs / 1000) + SESSION_SECONDS;
  return `${expiry}.${await hmac(secret, `va-session:${expiry}`)}`;
}

export async function verifySessionToken(secret, token, nowMs = Date.now()) {
  if (!secret || typeof token !== "string") return false;
  const [expiryText, signature] = token.split(".");
  const expiry = Number(expiryText);
  if (!Number.isFinite(expiry) || !signature) return false;
  if (expiry * 1000 < nowMs) return false;
  return sameString(signature, await hmac(secret, `va-session:${expiry}`));
}

export function readCookie(cookieHeader, name = COOKIE_NAME) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function sessionCookie(token) {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
}

export function clearedCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export async function isAuthenticated(request, password) {
  return verifySessionToken(password, readCookie(request.headers.get("cookie")));
}
