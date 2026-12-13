// Runs one audit: Ahrefs and Search Console in parallel, then PageSpeed on the
// homepage plus the top Search Console pages. Each source succeeds or fails on
// its own, so one missing key never loses the rest of the audit.

import { snapshotId } from "./dates.mjs";
import { buildSampleSources, SAMPLE_CLIENT } from "./sample.mjs";
import { fetchAhrefs } from "./sources/ahrefs.mjs";
import { gscTokenGetter } from "./google-oauth.mjs";
import { fetchGsc, getGoogleAccessToken } from "./sources/gsc.mjs";
import { fetchPsi, pickPsiUrls } from "./sources/psi.mjs";

function clientUrlProblem(config) {
  return config.client.urlRaw
    ? `CLIENT_URL is set to "${config.client.urlRaw}", which isn't a web address the app can read. Use the homepage address, e.g. https://www.example.com/`
    : "CLIENT_URL is not set, so there is no homepage to test. Add it in Netlify's environment variables and redeploy.";
}

async function settle(task) {
  try {
    return { ok: true, data: await task() };
  } catch (error) {
    return { ok: false, error: error?.message ?? String(error) };
  }
}

export async function runAudit({ config, googleConnection = null, fetchImpl = fetch, now = new Date(), onStep = async () => {}, getToken } = {}) {
  const startedAt = Date.now();
  const base = { id: snapshotId(now), createdAt: now.toISOString() };

  if (config.sampleMode) {
    await onStep("Generating sample data");
    return { ...base, mode: "sample", client: SAMPLE_CLIENT, durationMs: Date.now() - startedAt, sources: buildSampleSources(now) };
  }

  await onStep("Fetching Ahrefs and Search Console");
  const [ahrefs, gsc] = await Promise.all([
    settle(() => fetchAhrefs({ domain: config.client.domain, apiKey: config.ahrefsApiKey, fetchImpl, today: now })),
    settle(() =>
      fetchGsc({
        siteUrl: config.client.gscSiteUrl,
        google: config.google,
        brandTerms: config.client.brandTerms,
        fetchImpl,
        today: now,
        getToken:
          getToken ??
          gscTokenGetter({ config, connection: googleConnection, fetchImpl, serviceAccountToken: getGoogleAccessToken }),
      }),
    ),
  ]);

  const urls = pickPsiUrls(config.client.url, gsc.ok ? gsc.data.topPages : []);
  await onStep(`Running PageSpeed on ${urls.length} page${urls.length === 1 ? "" : "s"}`);
  const psi = config.client.url
    ? await settle(() => fetchPsi({ urls, apiKey: config.psiApiKey, fetchImpl }))
    : { ok: false, error: clientUrlProblem(config) };

  return {
    ...base,
    mode: "live",
    client: {
      name: config.client.name,
      url: config.client.url,
      domain: config.client.domain,
      brandTerms: config.client.brandTerms,
    },
    durationMs: Date.now() - startedAt,
    sources: { ahrefs, gsc, psi },
  };
}
