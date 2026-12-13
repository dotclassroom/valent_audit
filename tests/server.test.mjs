import assert from "node:assert/strict";
import { test } from "node:test";

import { runAudit } from "../netlify/shared/audit.mjs";
import { createSessionToken, passwordMatches, readCookie, verifySessionToken } from "../netlify/shared/auth.mjs";
import { normaliseClientUrl, publicSetup, readConfig } from "../netlify/shared/config.mjs";
import { shapeAhrefs } from "../netlify/shared/sources/ahrefs.mjs";
import { isBranded, periods, shapeGsc } from "../netlify/shared/sources/gsc.mjs";
import { pickPsiUrls, summarisePsi } from "../netlify/shared/sources/psi.mjs";

test("session tokens verify, expire and reject a different password", async () => {
  const now = Date.parse("2026-12-09T12:00:00Z");
  const token = await createSessionToken("secret", now);
  assert.equal(await verifySessionToken("secret", token, now), true);
  assert.equal(await verifySessionToken("other", token, now), false);
  assert.equal(await verifySessionToken("secret", token, now + 31 * 24 * 3600 * 1000), false);
  assert.equal(await verifySessionToken("secret", "123.forged", now), false);
  assert.equal(await verifySessionToken("secret", undefined, now), false);
});

test("password check", async () => {
  assert.equal(await passwordMatches("hunter2", "hunter2"), true);
  assert.equal(await passwordMatches("hunter3", "hunter2"), false);
  assert.equal(await passwordMatches(undefined, "hunter2"), false);
  assert.equal(await passwordMatches("anything", null), false);
});

test("cookie parsing", () => {
  assert.equal(readCookie("a=1; va_session=abc.def; b=2"), "abc.def");
  assert.equal(readCookie("a=1"), null);
  assert.equal(readCookie(null), null);
});

test("config derives domain and brand terms, and never exposes secrets", () => {
  const env = {
    CLIENT_URL: "https://www.acme-plant.test/",
    CLIENT_NAME: "Acme Plant",
    GOOGLE_PRIVATE_KEY: "-----BEGIN-----\\nabc\\n-----END-----",
    AHREFS_API_KEY: "secret-key",
  };
  const config = readConfig((name) => env[name]);
  assert.equal(config.client.domain, "acme-plant.test");
  assert.deepEqual(config.client.brandTerms, ["acme plant"]);
  assert.equal(config.google.privateKey, "-----BEGIN-----\nabc\n-----END-----");
  const exposed = JSON.stringify(publicSetup(config));
  assert.ok(!exposed.includes("secret-key"));
  assert.equal(publicSetup(config).configured.ahrefs, true);
  assert.equal(publicSetup(config).configured.gscAuth, false);
});

test("Search Console periods allow for the data lag and don't overlap", () => {
  const ranges = periods(new Date("2026-12-09T10:00:00Z"));
  assert.deepEqual(ranges.current, { startDate: "2026-11-09", endDate: "2026-12-06" });
  assert.deepEqual(ranges.previous, { startDate: "2026-10-12", endDate: "2026-11-08" });
  assert.equal(ranges.trend.endDate, "2026-12-06");
});

test("brand split and query sorting", () => {
  assert.equal(isBranded("Acme Plant Riyadh", ["acme"]), true);
  assert.equal(isBranded("excavator for sale", ["acme"]), false);
  const data = shapeGsc({
    ranges: {},
    dailyRows: [{ keys: ["2026-12-01"], clicks: 5, impressions: 100, ctr: 0.05, position: 8 }],
    currentRows: [{ clicks: 50, impressions: 1000, ctr: 0.05, position: 9 }],
    previousRows: [],
    queryRows: [
      { keys: ["acme plant"], clicks: 30, impressions: 60, ctr: 0.5, position: 1 },
      { keys: ["excavator"], clicks: 10, impressions: 900, ctr: 0.011, position: 12 },
    ],
    pageRows: [],
    brandTerms: ["acme"],
  });
  assert.equal(data.brandSplit.brand.clicks, 30);
  assert.equal(data.brandSplit.nonBrand.impressions, 900);
  assert.equal(data.topQueriesByClicks[0].query, "acme plant");
  assert.equal(data.topQueriesByImpressions[0].query, "excavator");
  assert.equal(data.previous.clicks, 0);
  assert.equal(data.previous.position, null);
});

test("Ahrefs responses are reshaped", () => {
  const data = shapeAhrefs({
    drHistory: { domain_ratings: [{ date: "2026-11-01", domain_rating: 30 }, { date: "2026-12-01", domain_rating: 31.5 }] },
    refdomainsHistory: { refdomains: [{ date: "2026-12-01", refdomains: 400 }] },
    backlinks: { metrics: { live: 5000, live_refdomains: 410, all_time: 9000, all_time_refdomains: 800 } },
    topPages: { pages: [{ url: "https://x.test/", sum_traffic: 120, keywords: 40, top_keyword: "x", top_keyword_best_position: 1, referring_domains: 12 }] },
  });
  assert.equal(data.domainRating, 31.5);
  assert.equal(data.backlinks.liveReferringDomains, 410);
  assert.equal(data.topPages[0].traffic, 120);
});

test("PageSpeed URL picking: homepage first, no duplicates, capped", () => {
  const urls = pickPsiUrls("https://www.x.test/", [
    { url: "https://www.x.test" },
    { url: "https://www.x.test/a/" },
    { url: "https://www.x.test/a" },
    { url: "https://www.x.test/b/" },
    { url: "https://www.x.test/c/" },
    { url: "https://www.x.test/d/" },
    { url: "https://www.x.test/e/" },
    { url: "https://www.x.test/f/" },
  ]);
  assert.deepEqual(urls, [
    "https://www.x.test/",
    "https://www.x.test/a/",
    "https://www.x.test/b/",
    "https://www.x.test/c/",
    "https://www.x.test/d/",
    "https://www.x.test/e/",
  ]);
});

test("PageSpeed summary handles page data, origin fallback and missing field data", () => {
  const lighthouseResult = {
    categories: { performance: { score: 0.42 }, accessibility: { score: 0.9 }, "best-practices": { score: 1 }, seo: { score: 0.85 } },
    audits: { "largest-contentful-paint": { numericValue: 4100 }, "cumulative-layout-shift": { numericValue: 0.12 } },
  };
  const metrics = {
    LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2600, category: "AVERAGE" },
    CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 8, category: "FAST" },
  };
  const page = summarisePsi({ lighthouseResult, loadingExperience: { metrics, overall_category: "AVERAGE" } });
  assert.equal(page.scores.performance, 42);
  assert.equal(page.fieldSource, "page");
  assert.equal(page.field.cls, 0.08);

  const origin = summarisePsi({
    lighthouseResult,
    loadingExperience: { metrics, origin_fallback: true },
    originLoadingExperience: { metrics, overall_category: "FAST" },
  });
  assert.equal(origin.fieldSource, "origin");
  assert.equal(origin.field.overall, "FAST");

  assert.equal(summarisePsi({ lighthouseResult }).fieldSource, "none");
});

test("a live audit with no keys still completes, with each source reporting its error", async () => {
  const config = readConfig((name) => ({ CLIENT_URL: "https://www.x.test/" })[name]);
  const failingFetch = async () => new Response("quota", { status: 429 });
  const snapshot = await runAudit({ config, fetchImpl: failingFetch, now: new Date("2026-12-09T10:00:00Z") });
  assert.equal(snapshot.mode, "live");
  assert.match(snapshot.sources.ahrefs.error, /AHREFS_API_KEY/);
  assert.match(snapshot.sources.gsc.error, /GSC_SITE_URL/);
  assert.equal(snapshot.sources.psi.ok, false);
  assert.match(snapshot.sources.psi.error, /429/);
});

test("a live audit with working sources", async () => {
  const env = {
    CLIENT_URL: "https://www.x.test/",
    GSC_SITE_URL: "sc-domain:x.test",
    AHREFS_API_KEY: "k",
    GOOGLE_CLIENT_EMAIL: "a@b",
    GOOGLE_PRIVATE_KEY: "k",
  };
  const config = readConfig((name) => env[name]);
  const calls = [];
  const fakeFetch = async (url) => {
    const href = String(url);
    calls.push(href);
    if (href.includes("searchconsole")) {
      return Response.json({ rows: [{ keys: ["https://www.x.test/page/"], clicks: 3, impressions: 30, ctr: 0.1, position: 4 }] });
    }
    if (href.includes("pagespeedonline")) {
      return Response.json({ lighthouseResult: { categories: { performance: { score: 0.5 } }, audits: {} } });
    }
    if (href.includes("limits-and-usage")) {
      return Response.json({ limits_and_usage: { units_usage_workspace: calls.length > 2 ? 1400 : 1000 } });
    }
    return Response.json({});
  };
  const snapshot = await runAudit({ config, fetchImpl: fakeFetch, getToken: async () => "token", now: new Date("2026-12-09T10:00:00Z") });
  assert.equal(snapshot.sources.ahrefs.ok, true);
  assert.equal(snapshot.sources.ahrefs.data.unitsUsed, 400);
  assert.equal(snapshot.sources.gsc.ok, true);
  assert.deepEqual(snapshot.sources.psi.data.urls, ["https://www.x.test/", "https://www.x.test/page/"]);
  assert.equal(snapshot.sources.psi.data.runs.length, 4);
  assert.ok(calls.some((href) => href.includes("sc-domain%3Ax.test")));
});

test("sample mode needs no keys and produces every source", async () => {
  const config = readConfig((name) => ({ SAMPLE_MODE: "true" })[name]);
  const snapshot = await runAudit({ config, now: new Date("2026-12-09T10:00:00Z") });
  assert.equal(snapshot.mode, "sample");
  assert.equal(snapshot.sources.gsc.data.daily.length, 365);
  assert.equal(snapshot.sources.psi.data.runs.length, 12);
  assert.ok(snapshot.sources.ahrefs.data.domainRating > 0);
});

test("CLIENT_URL is accepted with or without https://, and rejected when unusable", () => {
  assert.equal(normaliseClientUrl("https://www.acme-plant.test/"), "https://www.acme-plant.test/");
  assert.equal(normaliseClientUrl("https://www.acme-plant.test"), "https://www.acme-plant.test/");
  assert.equal(normaliseClientUrl("www.acme-plant.test"), "https://www.acme-plant.test/");
  assert.equal(normaliseClientUrl("acme-plant.test"), "https://acme-plant.test/");
  assert.equal(normaliseClientUrl("http://acme-plant.test/"), "http://acme-plant.test/");
  assert.equal(normaliseClientUrl("not a url"), null);
  assert.equal(normaliseClientUrl("localhost"), null);
  assert.equal(normaliseClientUrl(null), null);
  const config = readConfig((name) => ({ CLIENT_URL: "www.acme-plant.test" })[name]);
  assert.equal(config.client.domain, "acme-plant.test");
  assert.equal(publicSetup(config).configured.clientUrl, true);
});

test("PageSpeed explains a missing or unreadable CLIENT_URL", async () => {
  const now = new Date("2026-12-09T10:00:00Z");
  const missing = await runAudit({ config: readConfig(() => undefined), fetchImpl: async () => Response.json({}), now });
  assert.match(missing.sources.psi.error, /CLIENT_URL is not set/);
  const bad = await runAudit({ config: readConfig((name) => ({ CLIENT_URL: "not a url" })[name]), fetchImpl: async () => Response.json({}), now });
  assert.match(bad.sources.psi.error, /is set to "not a url"/);
  assert.equal(publicSetup(readConfig((name) => ({ CLIENT_URL: "not a url" })[name])).configured.clientUrl, false);
});

test("service account values pasted with JSON quotes still work", () => {
  const env = {
    GOOGLE_CLIENT_EMAIL: '"audit@proj.iam.gserviceaccount.com",',
    GOOGLE_PRIVATE_KEY: '"-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n",',
  };
  const config = readConfig((name) => env[name]);
  assert.equal(config.google.clientEmail, "audit@proj.iam.gserviceaccount.com");
  assert.equal(config.google.privateKey, "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n");
});
