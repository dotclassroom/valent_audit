// Google Search Console: performance trend, top queries (with brand split) and top pages.
// Docs: https://developers.google.com/webmaster-tools/v1/searchanalytics/query
//
// Authenticates as a service account. The service account's email must be added
// as a user on the Search Console property (Restricted permission is enough).

import { JWT } from "google-auth-library";
import { addDays, isoDate } from "../dates.mjs";

const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
// Search Console data lags by roughly two to three days.
const DATA_LAG_DAYS = 3;
const TREND_DAYS = 365;
const PERIOD_DAYS = 28;
export const TOP_ROWS = 50;

export async function getGoogleAccessToken({ clientEmail, privateKey }) {
  if (!clientEmail || !privateKey) throw new Error("GOOGLE_CLIENT_EMAIL and GOOGLE_PRIVATE_KEY must both be set.");
  const client = new JWT({ email: clientEmail, key: privateKey, scopes: [SCOPE] });
  const { token } = await client.getAccessToken();
  if (!token) throw new Error("Google did not return an access token for the service account.");
  return token;
}

async function querySearchAnalytics(siteUrl, body, { token, fetchImpl }) {
  const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    const hint =
      response.status === 403
        ? " Check the service account email is added as a user on this Search Console property, and GSC_SITE_URL matches the property exactly."
        : "";
    throw new Error(`Search Console returned ${response.status}: ${text.slice(0, 200)}${hint}`);
  }
  return (await response.json()).rows ?? [];
}

export function periods(today) {
  const end = addDays(today, -DATA_LAG_DAYS);
  return {
    trend: { startDate: isoDate(addDays(end, -(TREND_DAYS - 1))), endDate: isoDate(end) },
    current: { startDate: isoDate(addDays(end, -(PERIOD_DAYS - 1))), endDate: isoDate(end) },
    previous: {
      startDate: isoDate(addDays(end, -(2 * PERIOD_DAYS - 1))),
      endDate: isoDate(addDays(end, -PERIOD_DAYS)),
    },
  };
}

export function isBranded(query, brandTerms) {
  const text = query.toLowerCase();
  return brandTerms.some((term) => term && text.includes(term));
}

function totalsFrom(rows) {
  const row = rows[0];
  return row
    ? { clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position }
    : { clicks: 0, impressions: 0, ctr: 0, position: null };
}

export function shapeGsc({ ranges, dailyRows, currentRows, previousRows, queryRows, pageRows, brandTerms }) {
  const queries = queryRows.map((row) => ({
    query: row.keys[0],
    clicks: row.clicks,
    impressions: row.impressions,
    ctr: row.ctr,
    position: row.position,
    branded: isBranded(row.keys[0], brandTerms),
  }));

  const split = { brand: { clicks: 0, impressions: 0 }, nonBrand: { clicks: 0, impressions: 0 } };
  for (const query of queries) {
    const bucket = query.branded ? split.brand : split.nonBrand;
    bucket.clicks += query.clicks;
    bucket.impressions += query.impressions;
  }

  return {
    ranges,
    daily: dailyRows.map((row) => ({
      date: row.keys[0],
      clicks: row.clicks,
      impressions: row.impressions,
      ctr: row.ctr,
      position: row.position,
    })),
    current: totalsFrom(currentRows),
    previous: totalsFrom(previousRows),
    // Search Console hides rare (anonymised) queries, so this split covers identified queries only.
    brandSplit: { ...split, brandTerms },
    topQueriesByClicks: [...queries].sort((a, b) => b.clicks - a.clicks).slice(0, TOP_ROWS),
    topQueriesByImpressions: [...queries].sort((a, b) => b.impressions - a.impressions).slice(0, TOP_ROWS),
    topPages: pageRows
      .map((row) => ({ url: row.keys[0], clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position }))
      .sort((a, b) => b.clicks - a.clicks),
  };
}

export async function fetchGsc({ siteUrl, google, brandTerms, fetchImpl = fetch, today = new Date(), getToken = getGoogleAccessToken }) {
  if (!siteUrl) throw new Error("GSC_SITE_URL is not set.");
  const token = await getToken(google);
  const options = { token, fetchImpl };
  const ranges = periods(today);

  const [dailyRows, currentRows, previousRows, queryRows, pageRows] = await Promise.all([
    querySearchAnalytics(siteUrl, { ...ranges.trend, dimensions: ["date"], rowLimit: 1000 }, options),
    querySearchAnalytics(siteUrl, { ...ranges.current }, options),
    querySearchAnalytics(siteUrl, { ...ranges.previous }, options),
    querySearchAnalytics(siteUrl, { ...ranges.current, dimensions: ["query"], rowLimit: 1000 }, options),
    querySearchAnalytics(siteUrl, { ...ranges.current, dimensions: ["page"], rowLimit: TOP_ROWS }, options),
  ]);

  return shapeGsc({ ranges, dailyRows, currentRows, previousRows, queryRows, pageRows, brandTerms });
}
