// GET /api/google/sites -> the Search Console properties the connected Google account can see,
// so GSC_SITE_URL can be copied exactly.

import { listSites, refreshAccessToken } from "../shared/google-oauth.mjs";
import { json, requireSession } from "../shared/http.mjs";
import { readGoogleConnection } from "../shared/store.mjs";

export default async (request) => {
  const [config, denied] = await requireSession(request);
  if (denied) return denied;

  const connection = await readGoogleConnection();
  if (!connection?.refreshToken) return json({ error: "Search Console isn't connected." }, { status: 409 });

  try {
    const token = await refreshAccessToken({
      refreshToken: connection.refreshToken,
      clientId: config.google.oauthClientId,
      clientSecret: config.google.oauthClientSecret,
    });
    return json({ sites: await listSites({ token }), inUse: config.client.gscSiteUrl });
  } catch (error) {
    return json({ error: error?.message ?? String(error) }, { status: 502 });
  }
};

export const config = { path: "/api/google/sites" };
