// Made-up audit data for a fictional business, used when SAMPLE_MODE=true.
// Lets the dashboard be tried end to end without any API keys.
// None of this describes a real website.

import { addDays, addMonths, isoDate } from "./dates.mjs";
import { periods, shapeGsc } from "./sources/gsc.mjs";
import { STRATEGIES } from "./sources/psi.mjs";

export const SAMPLE_CLIENT = {
  name: "Example Machinery (sample)",
  url: "https://www.example-machinery.test/",
  domain: "example-machinery.test",
  brandTerms: ["example machinery", "exmach"],
};

// Deterministic pseudo-random numbers so every sample audit looks the same.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function sampleAhrefs(today, random) {
  const domainRatingHistory = [];
  const referringDomainsHistory = [];
  for (let i = 12; i >= 0; i--) {
    const date = isoDate(addMonths(today, -i));
    domainRatingHistory.push({ date, value: Math.round((31 + (12 - i) * 0.6 + random() * 1.5) * 10) / 10 });
    referringDomainsHistory.push({ date, value: Math.round(380 + (12 - i) * 9 + random() * 12) });
  }
  const pages = [
    ["", "example machinery", 1],
    ["excavators/", "used excavators for sale", 4],
    ["wheel-loaders/", "wheel loader prices", 6],
    ["rental/", "construction equipment rental", 9],
    ["parts/", "excavator parts", 7],
    ["service/", "heavy equipment servicing", 5],
    ["generators/", "industrial generators", 11],
    ["blog/excavator-maintenance-checklist/", "excavator maintenance checklist", 3],
    ["contact/", "example machinery contact", 1],
    ["about/", "example machinery history", 2],
  ];
  return {
    domainRating: domainRatingHistory.at(-1).value,
    domainRatingHistory,
    referringDomainsHistory,
    backlinks: {
      live: 6120,
      liveReferringDomains: referringDomainsHistory.at(-1).value,
      allTime: 15400,
      allTimeReferringDomains: 910,
    },
    topPages: pages.map(([path, keyword, position], i) => ({
      url: SAMPLE_CLIENT.url + path,
      traffic: Math.round(4200 / (i + 1) + random() * 40),
      keywords: Math.round(320 / (i + 1) + random() * 20),
      topKeyword: keyword,
      topKeywordPosition: position,
      referringDomains: Math.round(140 / (i + 1)),
    })),
    unitsUsed: 0,
  };
}

function sampleGsc(today, random) {
  const ranges = periods(today);
  const dailyRows = [];
  const start = new Date(`${ranges.trend.startDate}T00:00:00Z`);
  for (let i = 0; i < 365; i++) {
    const date = addDays(start, i);
    const weekday = date.getUTCDay();
    const weekendDip = weekday === 0 || weekday === 6 ? 0.6 : 1;
    const growth = 1 + i / 600;
    const impressions = Math.round((2400 + random() * 400) * weekendDip * growth);
    const clicks = Math.round(impressions * (0.031 + random() * 0.006));
    dailyRows.push({
      keys: [isoDate(date)],
      clicks,
      impressions,
      ctr: clicks / impressions,
      position: 14.5 - i / 120 + random() * 0.8,
    });
  }
  const sum = (rows) => {
    const clicks = rows.reduce((total, row) => total + row.clicks, 0);
    const impressions = rows.reduce((total, row) => total + row.impressions, 0);
    const position = rows.reduce((total, row) => total + row.position * row.impressions, 0) / impressions;
    return [{ clicks, impressions, ctr: clicks / impressions, position }];
  };
  const queries = [
    "example machinery", "exmach", "used excavators for sale", "wheel loader prices", "construction equipment rental",
    "excavator parts", "heavy equipment servicing", "mini excavator hire", "industrial generators", "backhoe loader",
    "excavator maintenance checklist", "example machinery contact", "telehandler for sale", "dozer rental near me",
    "hydraulic hammer", "compact track loader", "generator rental", "excavator bucket sizes", "skid steer attachments",
    "road roller price",
  ];
  const queryRows = queries.map((query, i) => {
    const impressions = Math.round(9000 / (i + 1.5) + random() * 150);
    const ctr = i < 2 ? 0.22 : 0.012 + random() * 0.04;
    return { keys: [query], impressions, clicks: Math.round(impressions * ctr), ctr, position: i < 2 ? 1.1 : 3 + i * 0.7 + random() * 2 };
  });
  const pageRows = sampleAhrefs(today, seededRandom(7)).topPages.map((page, i) => {
    const impressions = Math.round(30000 / (i + 1) + random() * 500);
    const ctr = 0.015 + random() * 0.02;
    return { keys: [page.url], impressions, clicks: Math.round(impressions * ctr), ctr, position: 4 + i + random() * 2 };
  });
  return shapeGsc({
    ranges,
    dailyRows,
    currentRows: sum(dailyRows.slice(-28)),
    previousRows: sum(dailyRows.slice(-56, -28)),
    queryRows,
    pageRows,
    brandTerms: SAMPLE_CLIENT.brandTerms,
  });
}

function samplePsi(urls, random) {
  const runs = urls.flatMap((url) =>
    STRATEGIES.map((strategy) => {
      const mobile = strategy === "mobile";
      const performance = Math.round((mobile ? 48 : 78) + random() * 20);
      return {
        url,
        strategy,
        ok: true,
        scores: { performance, accessibility: Math.round(82 + random() * 12), bestPractices: Math.round(75 + random() * 20), seo: Math.round(85 + random() * 13) },
        lab: {
          lcpMs: Math.round((mobile ? 3600 : 1700) + random() * 1500),
          cls: Math.round(random() * 0.2 * 1000) / 1000,
          tbtMs: Math.round((mobile ? 450 : 90) + random() * 300),
          fcpMs: Math.round((mobile ? 1900 : 800) + random() * 600),
          speedIndexMs: Math.round((mobile ? 4200 : 1900) + random() * 1500),
        },
        field: { overall: "AVERAGE", lcpMs: 2900, lcpCategory: "AVERAGE", inpMs: 240, inpCategory: "AVERAGE", cls: 0.06, clsCategory: "FAST" },
        fieldSource: url === urls[0] ? "page" : "origin",
      };
    }),
  );
  return { urls, runs };
}

export function buildSampleSources(today = new Date()) {
  const random = seededRandom(42);
  const gsc = sampleGsc(today, random);
  const urls = [SAMPLE_CLIENT.url, ...gsc.topPages.map((page) => page.url).filter((url) => url !== SAMPLE_CLIENT.url).slice(0, 5)];
  return {
    ahrefs: { ok: true, data: sampleAhrefs(today, random) },
    gsc: { ok: true, data: gsc },
    psi: { ok: true, data: samplePsi(urls, random) },
  };
}
