// Google PageSpeed Insights v5: Lighthouse scores, lab metrics and real-user
// (Chrome UX Report) field data for the homepage and the top Search Console pages.
// Docs: https://developers.google.com/speed/docs/insights/v5/get-started

const ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
const CATEGORIES = ["performance", "accessibility", "best-practices", "seo"];
export const STRATEGIES = ["mobile", "desktop"];
const TIMEOUT_MS = 90_000;

function normaliseUrl(url) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

function sameUrl(a, b) {
  const strip = (url) => url.replace(/\/$/, "");
  return strip(a) === strip(b);
}

// Homepage first, then the top Search Console pages by clicks, without duplicates.
export function pickPsiUrls(homeUrl, gscTopPages = [], extra = 5) {
  const urls = [];
  const add = (url) => {
    const normalised = normaliseUrl(url);
    if (normalised && !urls.some((existing) => sameUrl(existing, normalised))) urls.push(normalised);
  };
  if (homeUrl) add(homeUrl);
  for (const page of gscTopPages) {
    if (urls.length >= 1 + extra) break;
    add(page.url);
  }
  return urls;
}

const score = (category) => (category?.score == null ? null : Math.round(category.score * 100));
const numeric = (audits, id) => audits?.[id]?.numericValue ?? null;

function fieldMetrics(experience) {
  const metrics = experience?.metrics;
  if (!metrics) return null;
  const cls = metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE;
  return {
    overall: experience.overall_category ?? null,
    lcpMs: metrics.LARGEST_CONTENTFUL_PAINT_MS?.percentile ?? null,
    lcpCategory: metrics.LARGEST_CONTENTFUL_PAINT_MS?.category ?? null,
    inpMs: metrics.INTERACTION_TO_NEXT_PAINT?.percentile ?? null,
    inpCategory: metrics.INTERACTION_TO_NEXT_PAINT?.category ?? null,
    // The API reports CLS multiplied by 100.
    cls: cls?.percentile == null ? null : cls.percentile / 100,
    clsCategory: cls?.category ?? null,
  };
}

export function summarisePsi(json) {
  const lighthouse = json.lighthouseResult ?? {};
  const audits = lighthouse.audits ?? {};
  const pageField = json.loadingExperience && !json.loadingExperience.origin_fallback ? fieldMetrics(json.loadingExperience) : null;
  const originField = pageField ? null : fieldMetrics(json.originLoadingExperience);
  return {
    scores: {
      performance: score(lighthouse.categories?.performance),
      accessibility: score(lighthouse.categories?.accessibility),
      bestPractices: score(lighthouse.categories?.["best-practices"]),
      seo: score(lighthouse.categories?.seo),
    },
    lab: {
      lcpMs: numeric(audits, "largest-contentful-paint"),
      cls: numeric(audits, "cumulative-layout-shift"),
      tbtMs: numeric(audits, "total-blocking-time"),
      fcpMs: numeric(audits, "first-contentful-paint"),
      speedIndexMs: numeric(audits, "speed-index"),
    },
    // Real-user data for this page if Google has enough of it, otherwise for the whole site.
    field: pageField ?? originField,
    fieldSource: pageField ? "page" : originField ? "origin" : "none",
  };
}

async function runOnce({ url, strategy, apiKey, fetchImpl }) {
  const request = new URL(ENDPOINT);
  request.searchParams.set("url", url);
  request.searchParams.set("strategy", strategy);
  for (const category of CATEGORIES) request.searchParams.append("category", category);
  if (apiKey) request.searchParams.set("key", apiKey);

  const response = await fetchImpl(request, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`PageSpeed returned ${response.status}: ${text.slice(0, 200)}`);
  }
  return summarisePsi(await response.json());
}

export async function runPsi(job) {
  try {
    return { url: job.url, strategy: job.strategy, ok: true, ...(await runOnce(job)) };
  } catch (firstError) {
    try {
      // Lighthouse runs fail intermittently; one retry clears most of them.
      return { url: job.url, strategy: job.strategy, ok: true, ...(await runOnce(job)) };
    } catch (error) {
      return { url: job.url, strategy: job.strategy, ok: false, error: error.message ?? String(firstError) };
    }
  }
}

export async function fetchPsi({ urls, apiKey, fetchImpl = fetch, concurrency = 3 }) {
  if (!urls.length) throw new Error("No URLs to test. Set CLIENT_URL.");
  const jobs = urls.flatMap((url) => STRATEGIES.map((strategy) => ({ url, strategy, apiKey, fetchImpl })));
  const results = new Array(jobs.length);
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const index = next++;
      results[index] = await runPsi(jobs[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  if (results.every((result) => !result.ok)) throw new Error(`All PageSpeed runs failed. First error: ${results[0].error}`);
  return { urls, runs: results };
}
