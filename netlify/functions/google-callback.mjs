// GET /api/google/callback -> Google sends the user back here after sign-in.
// Swaps the one-time code for a refresh token and stores it.

import { readCookie } from "../shared/auth.mjs";
import {
  clearedStateCookie,
  emailFromIdToken,
  exchangeCode,
  redirectUriFor,
  STATE_COOKIE,
} from "../shared/google-oauth.mjs";
import { requireSession } from "../shared/http.mjs";
import { saveGoogleConnection } from "../shared/store.mjs";

function backToDashboard(params) {
  return new Response(null, {
    status: 302,
    headers: { Location: `/?${new URLSearchParams(params)}`, "Set-Cookie": clearedStateCookie() },
  });
}

export default async (request) => {
  const [config, denied] = await requireSession(request);
  if (denied) return new Response(null, { status: 302, headers: { Location: "/login.html" } });

  const url = new URL(request.url);
  const googleError = url.searchParams.get("error");
  if (googleError) {
    const message =
      googleError === "access_denied"
        ? "Google sign-in was cancelled, or this Google account isn't a test user on the OAuth app."
        : `Google sign-in failed: ${googleError}`;
    return backToDashboard({ google: "error", message });
  }

  const state = url.searchParams.get("state");
  const expected = readCookie(request.headers.get("cookie"), STATE_COOKIE);
  if (!state || !expected || state !== expected) {
    return backToDashboard({ google: "error", message: "The sign-in link expired or didn't match. Press Connect Search Console again." });
  }

  try {
    const tokens = await exchangeCode({
      code: url.searchParams.get("code"),
      clientId: config.google.oauthClientId,
      clientSecret: config.google.oauthClientSecret,
      redirectUri: redirectUriFor(config, request.url),
    });
    if (!tokens.refresh_token) {
      return backToDashboard({
        google: "error",
        message: "Google didn't return a long-lived token. Remove Valent Audit at myaccount.google.com/permissions, then connect again.",
      });
    }
    if (!String(tokens.scope ?? "").includes("webmasters")) {
      return backToDashboard({
        google: "error",
        message: "Search Console access wasn't granted. Connect again and tick the Search Console permission on Google's screen.",
      });
    }
    await saveGoogleConnection({
      refreshToken: tokens.refresh_token,
      email: emailFromIdToken(tokens.id_token),
      scope: tokens.scope,
      connectedAt: new Date().toISOString(),
    });
    return backToDashboard({ google: "connected" });
  } catch (error) {
    console.error("Google sign-in failed", error);
    return backToDashboard({ google: "error", message: error?.message ?? String(error) });
  }
};

export const config = { path: "/api/google/callback" };
