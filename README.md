# Valent Audit

A single-client audit dashboard. It pulls **Ahrefs**, **Google Search Console** and **PageSpeed Insights** data, saves each run as a snapshot, and groups the results under Valent's five themes. It's internal: one password, no user accounts.

It is a first step towards the full Valent Report reporting stack, not a replacement for it.

## What it shows

| Theme | Question | Data |
| --- | --- | --- |
| Presence | Are we found? | Search Console impressions and average position (28-day totals vs the previous 28 days, plus 12-month weekly trend); top queries by impressions |
| Preference | Are we chosen? | Search Console clicks and click-through rate, with trend; branded vs non-branded clicks |
| Relevance | Do we matter? | Search Console top queries and pages by clicks; Ahrefs top pages by estimated organic traffic |
| Authority | Are we trusted? | Ahrefs Domain Rating, referring domains and live backlinks, with 12-month history |
| Accuracy | Are we understood? | Not measured yet (placeholder) |
| Site health | *(not yet assigned to a theme)* | PageSpeed Insights for the homepage plus the top 5 Search Console pages, mobile and desktop: Lighthouse scores and real-user Core Web Vitals |

Each theme heading, card and KPI carries a coloured tag naming its source (GSC, Ahrefs, PageSpeed), so each source can be brought live and checked on its own. The theme mapping is a draft. Theme names and descriptions live in `src/themes.js`; which metric sits where is in `src/sections.jsx`.

## How it works

- **Run audit** calls a Netlify background function (`netlify/functions/run-audit-background.mjs`). It answers straight away and keeps working for up to 15 minutes. A run normally takes 1 to 3 minutes, mostly PageSpeed.
- Ahrefs and Search Console are fetched in parallel. PageSpeed then runs on the homepage and the top Search Console pages, 3 at a time, with one retry per page.
- Each source succeeds or fails on its own. A missing key shows an error in that section and the rest of the audit still saves.
- Snapshots are stored as JSON in **Netlify Blobs** (store `audits`). The dashboard lists every past audit so you can compare runs.
- A **password gate** (edge function `netlify/edge-functions/gate.mjs`) sends signed-out visitors to `/login.html`. Every function checks the session again. Sessions last 30 days and are signed with the password, so **changing the password signs everyone out**.
- API keys stay in Netlify environment variables and are only used server-side. Nothing secret reaches the browser.

## Setup

### 1. Netlify plan

Background functions need one of Netlify's **current credit-based plans (Free, Personal or Pro)** or Enterprise. They are **not available on older legacy Starter or Pro plans**. If your team is on a legacy plan, the audit button will fail; tell Claude and the audit can be split into shorter steps instead.

### 2. Connect the repo

1. In Netlify: **Add new project → Import an existing project → GitHub → `dotclassroom/valent_audit`**.
2. The build settings come from `netlify.toml` (`npm run build`, publish `dist`). Leave them as they are.
3. Before the first deploy, add the environment variables below, then deploy.

### 3. Environment variables

Set these under **Project configuration → Environment variables**. Tick **Contains secret values** for the keys and password.

| Variable | Example | Notes |
| --- | --- | --- |
| `DASHBOARD_PASSWORD` | a long random string | Required. The only login. |
| `CLIENT_NAME` | `Example Client` | Shown in the header. |
| `CLIENT_URL` | `https://www.example.com/` | Homepage. `www.example.com` also works. PageSpeed tests this page and the Ahrefs domain is taken from it. |
| `GSC_SITE_URL` | `sc-domain:example.com` | Must match the Search Console property exactly. Domain property: `sc-domain:example.com`. URL-prefix property: `https://www.example.com/` (with trailing slash). |
| `BRAND_TERMS` | `example` | Comma-separated. A query containing any of these counts as branded. Defaults to `CLIENT_NAME`. |
| `AHREFS_API_KEY` | | Ahrefs → Account settings → API keys. |
| `GOOGLE_CLIENT_EMAIL` | `audit@project.iam.gserviceaccount.com` | `client_email` from the service account JSON. |
| `GOOGLE_PRIVATE_KEY` | `-----BEGIN PRIVATE KEY-----\n…` | `private_key` from the same JSON, pasted as is. |
| `PSI_API_KEY` | | Needed in practice: without a key, PageSpeed shares a public daily quota that is often already used up, and every run fails with error 429. |
| `SAMPLE_MODE` | `true` | Optional. Generates made-up data and calls no APIs. Remove it (or set `false`) for real audits. |

**Try it first with sample data:** set only `DASHBOARD_PASSWORD` and `SAMPLE_MODE=true`, deploy, sign in and press Run audit.

### 4. Google Cloud: Search Console access and a PageSpeed key

1. Open the [Google Cloud console](https://console.cloud.google.com/) and create or pick a project.
2. **APIs & Services → Library**: enable **Google Search Console API** and **PageSpeed Insights API**.
3. **IAM & Admin → Service accounts → Create service account**. Give it a name such as `valent-audit`. It needs no project roles.
4. Open the service account → **Keys → Add key → Create new key → JSON**. Keep the downloaded file safe and never commit it. Copy `client_email` into `GOOGLE_CLIENT_EMAIL` and `private_key` into `GOOGLE_PRIVATE_KEY`.
   - If Google refuses to create a key, your organisation has a policy blocking service account keys (`iam.disableServiceAccountKeyCreation`). An admin can allow it for this project.
5. In [Search Console](https://search.google.com/search-console), open the client's property → **Settings → Users and permissions → Add user**. Enter the service account email with **Restricted** permission.
6. Back in Google Cloud, **APIs & Services → Credentials → Create credentials → API key**. Restrict it to the PageSpeed Insights API and put it in `PSI_API_KEY`.

After changing environment variables, redeploy (**Deploys → Trigger deploy**) so the functions pick them up.

## Costs

- **Ahrefs:** each audit uses roughly 550 to 600 API units (Domain Rating and referring domain history, backlink stats, top 20 pages). The exact figure is shown under Authority after each live run. The Lite plan includes 200,000 units a month.
- **Search Console and PageSpeed Insights:** free within Google's quotas. One audit makes 5 Search Console queries and 12 PageSpeed runs.
- **Netlify:** one background function run of a few minutes per audit, plus small blob storage.

## Local development

```bash
npm install
npm install -g netlify-cli
cp .env.example .env      # fill in, or set SAMPLE_MODE=true
netlify dev               # http://localhost:8888
npm test                  # server-side unit tests
```

`netlify dev` runs the edge gate, functions and a local Blobs store together.

## Project layout

```
netlify/
  edge-functions/gate.mjs        password gate for every page
  functions/
    login.mjs, logout.mjs        session cookie
    status.mjs                   run progress + which settings are configured
    audits.mjs                   list audits / fetch one snapshot
    run-audit-background.mjs     runs an audit (background, up to 15 min)
  shared/
    audit.mjs                    runs the three sources into one snapshot
    sources/ahrefs.mjs           Ahrefs API v3
    sources/gsc.mjs              Search Console API (service account)
    sources/psi.mjs              PageSpeed Insights v5
    sample.mjs                   made-up data for SAMPLE_MODE
    auth.mjs, config.mjs, store.mjs, http.mjs, dates.mjs
public/login.html                sign-in page
src/                             React dashboard (Vite)
  themes.js                      the five themes
  sections.jsx                   what each theme shows
tests/server.test.mjs            unit tests
```

## Security notes

- This repository is public. Keep client data, keys and the password out of it; they belong only in Netlify environment variables.
- Pages send `noindex` and `robots.txt` disallows crawling, but the password gate is what protects the data.
- The password is checked in constant time and failed attempts are slowed down. For stronger protection later, swap the gate for a proper login (for example Supabase magic links).
