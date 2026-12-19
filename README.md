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
- Data is stored in **Supabase** (Postgres). The tables are created by `supabase/migrations/*.sql`. Snapshots go in `audit_snapshots`, and the dashboard lists every past audit so you can compare runs. Row-level security is on for every table with no policies, so only the server functions (using the secret key) can read or write.
- A **password gate** (edge function `netlify/edge-functions/gate.mjs`) sends signed-out visitors to `/login.html`. Every function checks the session again. Sessions last 30 days and are signed with the password, so **changing the password signs everyone out**.
- API keys stay in Netlify environment variables and are only used server-side. Nothing secret reaches the browser.
- Search Console is read as a Google account you connect once from the dashboard (OAuth). The refresh token is encrypted (AES-256-GCM, `TOKEN_ENCRYPTION_KEY`) and kept in the `connections` table.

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
| `SUPABASE_URL` | `https://abcd….supabase.co` | Required. Supabase → Project Settings → API Keys. Use a separate dev project for Deploy Previews, Branch deploys and local work. |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` | Required. Server-only; bypasses row-level security. Mark as secret. |
| `TOKEN_ENCRYPTION_KEY` | 32 random bytes, base64 | Required to store sign-ins. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. Changing it means signing in again. Mark as secret. |
| `CLIENT_NAME` | `Example Client` | Shown in the header. |
| `CLIENT_URL` | `https://www.example.com/` | Homepage. `www.example.com` also works. PageSpeed tests this page and the Ahrefs domain is taken from it. |
| `GSC_SITE_URL` | `sc-domain:example.com` | Must match the Search Console property exactly. Domain property: `sc-domain:example.com`. URL-prefix property: `https://www.example.com/` (with trailing slash). |
| `BRAND_TERMS` | `example` | Comma-separated. A query containing any of these counts as branded. Defaults to `CLIENT_NAME`. |
| `AHREFS_API_KEY` | | Ahrefs → Account settings → API keys. |
| `GOOGLE_OAUTH_CLIENT_ID` | `1234-abc.apps.googleusercontent.com` | From the OAuth client (step 4). Used to sign in to Search Console. |
| `GOOGLE_OAUTH_CLIENT_SECRET` | | From the same OAuth client. Mark as secret. |
| `GOOGLE_OAUTH_REDIRECT_URI` | `https://audit.example.com/api/google/callback` | Optional. Only needed if the site is reached on a custom domain and you want that domain used for sign-in. |
| `GOOGLE_CLIENT_EMAIL`, `GOOGLE_PRIVATE_KEY` | | Optional alternative to sign-in: a service account. See "Search Console with a service account" below. |
| `PSI_API_KEY` | | Needed in practice: without a key, PageSpeed shares a public daily quota that is often already used up, and every run fails with error 429. |
| `SAMPLE_MODE` | `true` | Optional. Generates made-up data and calls no APIs. Remove it (or set `false`) for real audits. |

**Try it first with sample data:** set only `DASHBOARD_PASSWORD` and `SAMPLE_MODE=true`, deploy, sign in and press Run audit.

### 4. Search Console: sign in with Google

Audits read Search Console as a Google account you sign in with once. That account only needs to be able to see the property in Search Console; any permission level works, including Restricted. You don't need to be an owner, and nobody has to add a user.

**In Google Cloud** (any project you own, e.g. the one with your PageSpeed key):

1. **APIs & Services → Library**: enable **Google Search Console API**.
2. Open **Google Auth Platform** (APIs & Services → OAuth consent screen takes you there) and click **Get started**:
   - App name: `Valent Audit`. User support email and contact email: yours.
   - Audience: **External**.
   - Agree to the policy and click **Create**.
3. **Audience → Publish app** (to "In production"). Google then shows an "unverified app" warning when you sign in; click **Advanced → Go to Valent Audit**. That's expected for a private tool and is safe because you are the only user.
   - If you leave it in **Testing** instead, add your Google account under **Test users**. Google expires a test user's sign-in after 7 days, so you would have to press **Reconnect** weekly.
4. **Clients → Create client**:
   - Application type: **Web application**. Name: `Valent Audit`.
   - **Authorised redirect URIs → Add URI**: `https://YOUR-SITE.netlify.app/api/google/callback` (your Netlify address). For local development, also add `http://localhost:8888/api/google/callback`.
   - Click **Create** and copy the **Client ID** and **Client secret**. Google only shows the secret once.

**In Netlify:** add `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` (mark the secret as secret), then redeploy.

**In the dashboard:**

1. Press **Connect Search Console** and sign in with the Google account that can see the client's property.
2. Click **Show the properties this account can see**. Copy the one you want into `GSC_SITE_URL` in Netlify, exactly as shown, and redeploy.
3. Press **Run audit**.

The sign-in is stored as an encrypted refresh token in Supabase, which only this site's functions can read. **Disconnect** deletes it and revokes it at Google. If you switch the app from Testing to In production after connecting, press **Reconnect** once so the new sign-in doesn't expire.

**Common sign-in errors**

| Message | Fix |
| --- | --- |
| `redirect_uri_mismatch` | The redirect URI on the OAuth client must match the site address exactly, including `https://` and `/api/google/callback`. |
| "cancelled, or this Google account isn't a test user" | The app is in Testing and the account isn't a test user, or you pressed Cancel. |
| "expired or been revoked" when an audit runs | Press **Reconnect**. If it keeps happening weekly, publish the app (step 3). |
| Search Console 403 during an audit | `GSC_SITE_URL` doesn't match a property the signed-in account can see. Use the property list in the dashboard. |

### 5. PageSpeed key

In the same Google Cloud project: **APIs & Services → Library**, enable **PageSpeed Insights API**. Then **Credentials → Create credentials → API key**, restrict it to the PageSpeed Insights API, leave Application restrictions as None, and put it in `PSI_API_KEY`.

### Search Console with a service account (alternative)

If a sign-in isn't wanted, a service account also works: create one under **IAM & Admin → Service accounts**, add a JSON key, put `client_email` and `private_key` into `GOOGLE_CLIENT_EMAIL` and `GOOGLE_PRIVATE_KEY`, and add the service account's email as a user on the Search Console property. A connected Google sign-in takes priority over a service account.

Since about April 2026, Search Console has often refused newly created service accounts with "Failed to add user: email not found". This is a Google-side bug, which is why sign-in is the default.

After changing environment variables, redeploy (**Deploys → Trigger deploy**) so the functions pick them up.

## Costs

- **Ahrefs:** each audit uses roughly 550 to 600 API units (Domain Rating and referring domain history, backlink stats, top 20 pages). The exact figure is shown under Authority after each live run. The Lite plan includes 200,000 units a month.
- **Search Console and PageSpeed Insights:** free within Google's quotas. One audit makes 5 Search Console queries and 12 PageSpeed runs.
- **Netlify:** one background function run of a few minutes per audit, plus a small amount of Supabase storage.

## Local development

```bash
npm install
npm install -g netlify-cli
cp .env.example .env      # fill in, or set SAMPLE_MODE=true
netlify dev               # http://localhost:8888
npm test                  # server-side unit tests
```

`netlify dev` runs the edge gate and functions together. Local work uses the dev Supabase project set in `.env`.

## Project layout

```
netlify/
  edge-functions/gate.mjs        password gate for every page
  functions/
    login.mjs, logout.mjs        session cookie
    status.mjs                   run progress + which settings are configured
    audits.mjs                   list audits / fetch one snapshot
    run-audit-background.mjs     runs an audit (background, up to 15 min)
    google-connect.mjs           starts Google sign-in for Search Console
    google-callback.mjs          finishes sign-in, stores the refresh token
    google-disconnect.mjs        forgets and revokes the sign-in
    google-sites.mjs             lists properties the account can see
  shared/
    audit.mjs                    runs the three sources into one snapshot
    sources/ahrefs.mjs           Ahrefs API v3
    sources/gsc.mjs              Search Console API
    google-oauth.mjs             Google sign-in (OAuth) helpers
    sources/psi.mjs              PageSpeed Insights v5
    sample.mjs                   made-up data for SAMPLE_MODE
    auth.mjs, config.mjs, store.mjs, http.mjs, dates.mjs
public/login.html                sign-in page
src/                             React dashboard (Vite)
  themes.js                      the five themes
  sections.jsx                   what each theme shows
tests/                           unit tests (npm test)
```

## Security notes

- This repository is public. Keep client data, keys and the password out of it; they belong only in Netlify environment variables.
- Pages send `noindex` and `robots.txt` disallows crawling, but the password gate is what protects the data.
- The password is checked in constant time and failed attempts are slowed down. For stronger protection later, swap the gate for a proper login (for example Supabase magic links).
