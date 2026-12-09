// Reads the site's configuration from environment variables.
// `getEnv` is injectable so the same code runs in functions and in tests.

function defaultGetEnv(name) {
  if (globalThis.Netlify?.env) return globalThis.Netlify.env.get(name);
  return globalThis.process?.env?.[name];
}

export function domainFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function readConfig(getEnv = defaultGetEnv) {
  const get = (name) => {
    const value = getEnv(name);
    return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
  };

  const clientUrl = get("CLIENT_URL");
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
      domain: domainFromUrl(clientUrl),
      gscSiteUrl: get("GSC_SITE_URL"),
      brandTerms,
    },
    ahrefsApiKey: get("AHREFS_API_KEY"),
    google: {
      clientEmail: get("GOOGLE_CLIENT_EMAIL"),
      privateKey: get("GOOGLE_PRIVATE_KEY")?.replace(/\\n/g, "\n") ?? null,
    },
    psiApiKey: get("PSI_API_KEY"),
  };
}

// What the dashboard needs to show a setup checklist. Never includes secret values.
export function publicSetup(config) {
  return {
    client: { name: config.client.name, url: config.client.url, domain: config.client.domain },
    sampleMode: config.sampleMode,
    configured: {
      clientUrl: Boolean(config.client.url),
      ahrefs: Boolean(config.ahrefsApiKey),
      gsc: Boolean(config.client.gscSiteUrl && config.google.clientEmail && config.google.privateKey),
      psiKey: Boolean(config.psiApiKey),
    },
  };
}
