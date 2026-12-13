// GET /api/google/connect -> sends the signed-in dashboard user to Google's sign-in.

import { authorisationUrl, oauthConfigured, randomState, redirectUriFor, stateCookie } from "../shared/google-oauth.mjs";
import { requireSession } from "../shared/http.mjs";

function backToDashboard(params) {
  return new Response(null, { status: 302, headers: { Location: `/?${new URLSearchParams(params)}` } });
}

export default async (request) => {
  const [config, denied] = await requireSession(request);
  if (denied) return new Response(null, { status: 302, headers: { Location: "/login.html" } });

  if (!oauthConfigured(config)) {
    return backToDashboard({
      google: "error",
      message: "Add GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in Netlify, redeploy, then try again.",
    });
  }

  const state = randomState();
  const location = authorisationUrl({
    clientId: config.google.oauthClientId,
    redirectUri: redirectUriFor(config, request.url),
    state,
  });
  return new Response(null, { status: 302, headers: { Location: location, "Set-Cookie": stateCookie(state) } });
};

export const config = { path: "/api/google/connect" };
