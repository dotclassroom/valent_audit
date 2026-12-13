// Google sign-in (OAuth 2.0) for Search Console.
//
// The dashboard owner signs in once with the Google account that can see the
// Search Console property. Google returns a refresh token, which is kept in
// Netlify Blobs and exchanged for a short-lived access token on every audit.
// Docs: https://developers.google.com/identity/protocols/oauth2/web-server

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const SITES_URL = "https://searchconsole.googleapis.com/webmasters/v3/sites";

export const OAUTH_SCOPES = ["https://www.googleapis.com/auth/webmasters.readonly", "openid", "email"];
export const STATE_COOKIE = "va_google_state";
export const CALLBACK_PATH = "/api/google/callback";

export function oauthConfigured(config) {
  return Boolean(config.google.oauthClientId && config.google.oauthClientSecret);
}

// The address Google sends the user back to. Must match an "Authorised redirect
// URI" on the OAuth client exactly. GOOGLE_OAUTH_REDIRECT_URI overrides it.
export function redirectUriFor(config, requestUrl) {
  return config.google.oauthRedirectUri ?? new URL(CALLBACK_PATH, requestUrl).toString();
}

export function randomState() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Buffer.from(bytes).toString("base64url");
}

export function authorisationUrl({ clientId, redirectUri, state }) {
  const url = new URL(AUTH_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", OAUTH_SCOPES.join(" "));
  // "offline" + "consent" makes Google return a refresh token every time.
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent select_account");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", state);
  return url.toString();
}

export function stateCookie(state) {
  return `${STATE_COOKIE}=${state}; Path=/api/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600`;
}

export function clearedStateCookie() {
  return `${STATE_COOKIE}=; Path=/api/google; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

async function postForm(url, fields, fetchImpl) {
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

export async function exchangeCode({ code, clientId, clientSecret, redirectUri, fetchImpl = fetch }) {
  const { response, body } = await postForm(
    TOKEN_URL,
    { code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" },
    fetchImpl,
  );
  if (!response.ok) {
    const detail = String(body.error_description || body.error || `status ${response.status}`).replace(/\.+$/, "");
    const hint = body.error === "redirect_uri_mismatch" ? ` The OAuth client needs this exact redirect URI: ${redirectUri}` : "";
    throw new Error(`Google sign-in failed: ${detail}.${hint}`);
  }
  return body;
}

// The ID token comes straight from Google's token endpoint over TLS, so its
// payload can be read without verifying the signature. Only used for display.
export function emailFromIdToken(idToken) {
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    return payload.email ?? null;
  } catch {
    return null;
  }
}

export async function refreshAccessToken({ refreshToken, clientId, clientSecret, fetchImpl = fetch }) {
  const { response, body } = await postForm(
    TOKEN_URL,
    { refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret, grant_type: "refresh_token" },
    fetchImpl,
  );
  if (!response.ok || !body.access_token) {
    if (body.error === "invalid_grant") {
      throw new Error(
        "The Google sign-in for Search Console has expired or been revoked. Press 'Reconnect' at the top of the dashboard. " +
          "(If this happens about weekly, the OAuth app is still in Google's Testing mode; publish it to stop it.)",
      );
    }
    if (body.error === "invalid_client") {
      throw new Error("Google rejected the OAuth client. Check GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in Netlify.");
    }
    throw new Error(`Couldn't refresh the Google sign-in: ${body.error_description || body.error || `status ${response.status}`}`);
  }
  return body.access_token;
}

export async function revokeToken(token, fetchImpl = fetch) {
  try {
    await postForm(REVOKE_URL, { token }, fetchImpl);
  } catch {
    // Best effort: the stored token is deleted either way.
  }
}

export async function listSites({ token, fetchImpl = fetch }) {
  const response = await fetchImpl(SITES_URL, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Search Console returned ${response.status}: ${text.slice(0, 200)}`);
  }
  const body = await response.json();
  return (body.siteEntry ?? [])
    .map((site) => ({ siteUrl: site.siteUrl, permissionLevel: site.permissionLevel }))
    .sort((a, b) => a.siteUrl.localeCompare(b.siteUrl));
}

// Chooses how audits authenticate to Search Console: the signed-in Google
// account if connected, otherwise a service account if one is configured.
export function gscTokenGetter({ config, connection, fetchImpl = fetch, serviceAccountToken }) {
  if (connection?.refreshToken) {
    if (!oauthConfigured(config)) {
      return async () => {
        throw new Error("Search Console is connected, but GOOGLE_OAUTH_CLIENT_ID or GOOGLE_OAUTH_CLIENT_SECRET is missing in Netlify.");
      };
    }
    return () =>
      refreshAccessToken({
        refreshToken: connection.refreshToken,
        clientId: config.google.oauthClientId,
        clientSecret: config.google.oauthClientSecret,
        fetchImpl,
      });
  }
  if (config.google.clientEmail && config.google.privateKey) {
    return () => serviceAccountToken(config.google);
  }
  return async () => {
    throw new Error(
      oauthConfigured(config)
        ? "Search Console isn't connected yet. Press 'Connect Search Console' at the top of the dashboard."
        : "Search Console isn't set up. Add GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in Netlify (see README), then connect.",
    );
  };
}
