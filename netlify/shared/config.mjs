// Reads the site's configuration from environment variables.
// `getEnv` is injectable so the same code runs in functions and in tests.

function defaultGetEnv(name) {
  if (globalThis.Netlify?.env) return globalThis.Netlify.env.get(name);
  return globalThis.process?.env?.[name];
}

// Values copied out of the service account JSON often keep their quotes
// and a trailing comma: "-----BEGIN PRIVATE KEY-----\n...",
function unquote(value) {
  if (!value) return value;
  return value.replace(/,\s*$/, "").replace(/^"([\s\S]*)"$/, "$1");
}

export function domainFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

// Accepts "https://www.example.com/", "www.example.com" or "example.com".
// Returns a full URL, or null if the value isn't a usable web address.
export function normaliseClientUrl(raw) {
  if (!raw) return null;
  const value = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(value);
    return url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

export function readConfig(getEnv = defaultGetEnv) {
  const get = (name) => {
    const value = getEnv(name);
    return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
  };

  const clientUrlRaw = get("CLIENT_URL");
  const clientUrl = normaliseClientUrl(clientUrlRaw);
  const clientName = get("CLIENT_NAME") ?? domainFromUrl(clientUrl) ?? "Client";
  const brandTerms = (get("BRAND_TERMS") ?? clientName)
    .split(",")
    .map((term) => term.trim().toLowerCase())
    .filter(Boolean);

  return {
    password: get("DASHBOARD_PASSWORD"),
    sampleMode: (get("SAMPLE_MODE") ?? "").toLowerCase() === "true",
    client: {
      name: clientName,
      url: clientUrl,
      urlRaw: clientUrlRaw,
      domain: domainFromUrl(clientUrl),
      gscSiteUrl: get("GSC_SITE_URL"),
      brandTerms,
    },
    ahrefsApiKey: get("AHREFS_API_KEY"),
    google: {
      clientEmail: unquote(get("GOOGLE_CLIENT_EMAIL")),
      privateKey: unquote(get("GOOGLE_PRIVATE_KEY"))?.replace(/\\n/g, "\n") ?? null,
      oauthClientId: unquote(get("GOOGLE_OAUTH_CLIENT_ID")),
      oauthClientSecret: unquote(get("GOOGLE_OAUTH_CLIENT_SECRET")),
      oauthRedirectUri: get("GOOGLE_OAUTH_REDIRECT_URI"),
    },
    psiApiKey: get("PSI_API_KEY"),
  };
}

// What the dashboard needs to show a setup checklist. Never includes secret values.
// `connection` is the stored Google sign-in, if any.
export function publicSetup(config, connection = null) {
  const serviceAccount = Boolean(config.google.clientEmail && config.google.privateKey);
  const oauthReady = Boolean(config.google.oauthClientId && config.google.oauthClientSecret);
  return {
    client: { name: config.client.name, url: config.client.url, domain: config.client.domain },
    sampleMode: config.sampleMode,
    configured: {
      clientUrl: Boolean(config.client.url),
      ahrefs: Boolean(config.ahrefsApiKey),
      gscSite: Boolean(config.client.gscSiteUrl),
      gscAuth: Boolean((oauthReady && connection?.refreshToken) || serviceAccount),
      psiKey: Boolean(config.psiApiKey),
    },
    google: {
      gscSiteUrl: config.client.gscSiteUrl,
      oauthConfigured: oauthReady,
      connected: Boolean(connection?.refreshToken),
      email: connection?.email ?? null,
      connectedAt: connection?.connectedAt ?? null,
      serviceAccount,
      authMode: connection?.refreshToken && oauthReady ? "oauth" : serviceAccount ? "service-account" : "none",
    },
  };
}
