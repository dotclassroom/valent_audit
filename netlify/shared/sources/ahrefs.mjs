// Ahrefs API v3: authority (Domain Rating, referring domains, backlinks) and top pages.
// Docs: https://docs.ahrefs.com/docs/api/reference/introduction
//
// Approximate cost per audit on the default settings: a few hundred API units.
// The exact figure is measured from the account's usage counter and stored in
// the snapshot as `unitsUsed`.

import { addMonths, isoDate } from "../dates.mjs";

const BASE_URL = "https://api.ahrefs.com/v3";
export const TOP_PAGES_LIMIT = 20;

async function callAhrefs(path, params, { apiKey, fetchImpl }) {
  const url = new URL(`${BASE_URL}/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  const response = await fetchImpl(url, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Ahrefs ${path} returned ${response.status}: ${body.slice(0, 200)}`);
  }
  return response.json();
}

async function unitsUsedSoFar(options) {
  try {
    const result = await callAhrefs("subscription-info/limits-and-usage", {}, options);
    return result?.limits_and_usage?.units_usage_workspace ?? null;
  } catch {
    return null; // Usage reporting is a nice-to-have; never fail the audit over it.
  }
}

export function shapeAhrefs({ drHistory, refdomainsHistory, backlinks, topPages }) {
  const domainRatings = (drHistory?.domain_ratings ?? []).map((row) => ({
    date: row.date,
    value: row.domain_rating,
  }));
  const referringDomains = (refdomainsHistory?.refdomains ?? []).map((row) => ({
    date: row.date,
    value: row.refdomains,
  }));
  const metrics = backlinks?.metrics ?? {};
  return {
    domainRating: domainRatings.at(-1)?.value ?? null,
    domainRatingHistory: domainRatings,
    referringDomainsHistory: referringDomains,
    backlinks: {
      live: metrics.live ?? null,
      liveReferringDomains: metrics.live_refdomains ?? null,
      allTime: metrics.all_time ?? null,
      allTimeReferringDomains: metrics.all_time_refdomains ?? null,
    },
    topPages: (topPages?.pages ?? []).map((page) => ({
      url: page.url,
      traffic: page.sum_traffic ?? 0,
      keywords: page.keywords ?? 0,
      topKeyword: page.top_keyword ?? null,
      topKeywordPosition: page.top_keyword_best_position ?? null,
      referringDomains: page.referring_domains ?? 0,
    })),
  };
}

export async function fetchAhrefs({ domain, apiKey, fetchImpl = fetch, today = new Date() }) {
  if (!apiKey) throw new Error("AHREFS_API_KEY is not set.");
  if (!domain) throw new Error("CLIENT_URL is missing or isn't a web address the app can read, so there is no domain to look up.");

  const options = { apiKey, fetchImpl };
  const date = isoDate(today);
  const dateFrom = isoDate(addMonths(today, -12));
  const unitsBefore = await unitsUsedSoFar(options);

  const [drHistory, refdomainsHistory, backlinks, topPages] = await Promise.all([
    callAhrefs("site-explorer/domain-rating-history", { target: domain, date_from: dateFrom, history_grouping: "monthly" }, options),
    callAhrefs("site-explorer/refdomains-history", { target: domain, mode: "subdomains", date_from: dateFrom, history_grouping: "monthly" }, options),
    callAhrefs("site-explorer/backlinks-stats", { target: domain, mode: "subdomains", date }, options),
    callAhrefs(
      "site-explorer/top-pages",
      {
        target: domain,
        mode: "subdomains",
        date,
        select: "url,sum_traffic,keywords,top_keyword,top_keyword_best_position,referring_domains",
        order_by: "sum_traffic:desc",
        limit: TOP_PAGES_LIMIT,
      },
      options,
    ),
  ]);

  const unitsAfter = await unitsUsedSoFar(options);
  return {
    ...shapeAhrefs({ drHistory, refdomainsHistory, backlinks, topPages }),
    unitsUsed: unitsBefore != null && unitsAfter != null ? unitsAfter - unitsBefore : null,
  };
}
