import assert from "node:assert/strict";
import { test } from "node:test";

import { runAudit } from "../netlify/shared/audit.mjs";
import { publicSetup, readConfig } from "../netlify/shared/config.mjs";
import {
  authorisationUrl,
  emailFromIdToken,
  gscTokenGetter,
  listSites,
  redirectUriFor,
  refreshAccessToken,
} from "../netlify/shared/google-oauth.mjs";

const oauthEnv = {
  CLIENT_URL: "https://www.acme-plant.test/",
  GSC_SITE_URL: "sc-domain:acme-plant.test",
  GOOGLE_OAUTH_CLIENT_ID: "client-id.apps.googleusercontent.com",
  GOOGLE_OAUTH_CLIENT_SECRET: "client-secret",
};
const configFrom = (env) => readConfig((name) => env[name]);

test("authorisation URL asks for read-only Search Console access and a refresh token", () => {
  const url = new URL(authorisationUrl({ clientId: "id", redirectUri: "https://x.test/api/google/callback", state: "abc" }));
  assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.match(url.searchParams.get("prompt"), /consent/);
  assert.match(url.searchParams.get("scope"), /webmasters\.readonly/);
  assert.doesNotMatch(url.searchParams.get("scope"), /webmasters( |$)/);
  assert.equal(url.searchParams.get("state"), "abc");
  assert.equal(url.searchParams.get("redirect_uri"), "https://x.test/api/google/callback");
});

test("redirect URI comes from the request unless overridden", () => {
  assert.equal(redirectUriFor(configFrom(oauthEnv), "https://valent.netlify.app/api/google/connect"), "https://valent.netlify.app/api/google/callback");
  const overridden = configFrom({ ...oauthEnv, GOOGLE_OAUTH_REDIRECT_URI: "https://audit.example.com/api/google/callback" });
  assert.equal(redirectUriFor(overridden, "https://valent.netlify.app/x"), "https://audit.example.com/api/google/callback");
});

test("email is read from the ID token", () => {
  const payload = Buffer.from(JSON.stringify({ email: "craig@example.com" })).toString("base64url");
  assert.equal(emailFromIdToken(`header.${payload}.sig`), "craig@example.com");
  assert.equal(emailFromIdToken("garbage"), null);
  assert.equal(emailFromIdToken(undefined), null);
});

test("refresh explains an expired or revoked sign-in", async () => {
  const fetchImpl = async () => Response.json({ error: "invalid_grant" }, { status: 400 });
  await assert.rejects(refreshAccessToken({ refreshToken: "r", clientId: "c", clientSecret: "s", fetchImpl }), /expired or been revoked.*Reconnect/);
  const badClient = async () => Response.json({ error: "invalid_client" }, { status: 401 });
  await assert.rejects(refreshAccessToken({ refreshToken: "r", clientId: "c", clientSecret: "s", fetchImpl: badClient }), /GOOGLE_OAUTH_CLIENT_ID/);
});

test("token getter prefers the Google sign-in, falls back to a service account, and explains when neither exists", async () => {
  const fetchImpl = async () => Response.json({ access_token: "from-oauth" });
  const serviceAccountToken = async () => "from-service-account";
  const config = configFrom({ ...oauthEnv, GOOGLE_CLIENT_EMAIL: "sa@x", GOOGLE_PRIVATE_KEY: "k" });

  assert.equal(await gscTokenGetter({ config, connection: { refreshToken: "r" }, fetchImpl, serviceAccountToken })(), "from-oauth");
  assert.equal(await gscTokenGetter({ config, connection: null, fetchImpl, serviceAccountToken })(), "from-service-account");
  await assert.rejects(gscTokenGetter({ config: configFrom(oauthEnv), connection: null, fetchImpl, serviceAccountToken })(), /Connect Search Console/);
  await assert.rejects(gscTokenGetter({ config: configFrom({}), connection: null, fetchImpl, serviceAccountToken })(), /GOOGLE_OAUTH_CLIENT_ID/);
  await assert.rejects(
    gscTokenGetter({ config: configFrom({}), connection: { refreshToken: "r" }, fetchImpl, serviceAccountToken })(),
    /connected, but GOOGLE_OAUTH_CLIENT_ID/,
  );
});

test("setup reports the connection without exposing the refresh token", () => {
  const connection = { refreshToken: "secret-refresh", email: "craig@example.com", connectedAt: "2026-12-13T12:00:00Z" };
  const setup = publicSetup(configFrom(oauthEnv), connection);
  assert.equal(setup.google.connected, true);
  assert.equal(setup.google.authMode, "oauth");
  assert.equal(setup.configured.gscAuth, true);
  assert.equal(setup.google.gscSiteUrl, "sc-domain:acme-plant.test");
  assert.ok(!JSON.stringify(setup).includes("secret-refresh"));
  assert.ok(!JSON.stringify(setup).includes("client-secret"));
  assert.equal(publicSetup(configFrom(oauthEnv), null).configured.gscAuth, false);
});

test("an audit with a stored Google sign-in calls Search Console with the refreshed token", async () => {
  const seen = [];
  const fetchImpl = async (url, options = {}) => {
    const href = String(url);
    if (href === "https://oauth2.googleapis.com/token") {
      const body = new URLSearchParams(options.body);
      assert.equal(body.get("grant_type"), "refresh_token");
      assert.equal(body.get("refresh_token"), "stored-refresh");
      return Response.json({ access_token: "fresh-access" });
    }
    if (href.includes("searchconsole")) {
      seen.push(options.headers.Authorization);
      return Response.json({ rows: [] });
    }
    return Response.json({ lighthouseResult: { categories: {}, audits: {} } });
  };
  const snapshot = await runAudit({
    config: configFrom(oauthEnv),
    googleConnection: { refreshToken: "stored-refresh" },
    fetchImpl,
    now: new Date("2026-12-13T10:00:00Z"),
  });
  assert.equal(snapshot.sources.gsc.ok, true, snapshot.sources.gsc.error);
  assert.equal(seen.length, 5);
  assert.ok(seen.every((header) => header === "Bearer fresh-access"));
});

test("sites are listed in order with their permission level", async () => {
  const fetchImpl = async () =>
    Response.json({ siteEntry: [{ siteUrl: "sc-domain:b.test", permissionLevel: "siteOwner" }, { siteUrl: "https://a.test/", permissionLevel: "siteRestrictedUser" }] });
  const sites = await listSites({ token: "t", fetchImpl });
  assert.deepEqual(sites.map((site) => site.siteUrl), ["https://a.test/", "sc-domain:b.test"]);
});
