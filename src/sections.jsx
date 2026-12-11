// The dashboard body: one section per Valent theme, plus site health.
// Each section only reads the snapshot; a failed source shows its error in place.

import { Card, DataTable, FieldValue, Grid, Kpi, KpiRow, ScoreBadge, Section, SourceError } from "./components/ui.jsx";
import { TrendChart } from "./components/TrendChart.jsx";
import {
  formatCls,
  formatCompact,
  formatDate,
  formatMs,
  formatNumber,
  formatPercent,
  formatPosition,
  shortUrl,
} from "./format.js";
import { SITE_HEALTH, THEMES } from "./themes.js";
import { toWeekly } from "./weekly.js";

const theme = (id) => THEMES.find((item) => item.id === id);

function rangeNote(gsc) {
  const { current } = gsc.ranges ?? {};
  return current ? `Last 28 days: ${formatDate(current.startDate)} to ${formatDate(current.endDate)}` : null;
}

function PageLink({ url }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" title={url}>
      {shortUrl(url)}
    </a>
  );
}

function Presence({ gsc, weekly }) {
  return (
    <Section theme={theme("presence")} sources={["gsc"]}>
      {!gsc.ok ? (
        <SourceError source="gsc" error={gsc.error} />
      ) : (
        <>
          <KpiRow>
            <Kpi source="gsc" label="Impressions" value={formatCompact(gsc.data.current.impressions)} current={gsc.data.current.impressions} previous={gsc.data.previous.impressions} note={rangeNote(gsc.data)} />
            <Kpi source="gsc"
              label="Average position"
              value={formatPosition(gsc.data.current.position)}
              current={gsc.data.current.position}
              previous={gsc.data.previous.position}
              lowerIsBetter
              note="Lower is better"
            />
          </KpiRow>
          <Grid>
            <Card source="gsc" title="Weekly impressions" subtitle="Google Search, last 12 months">
              <TrendChart data={weekly} xKey="week" yKey="impressions" formatValue={formatCompact} formatTooltip={formatNumber} />
            </Card>
            <Card source="gsc" title="Weekly average position" subtitle="Impression-weighted; higher on the chart is better">
              <TrendChart data={weekly} xKey="week" yKey="position" formatValue={formatPosition} reversed />
            </Card>
          </Grid>
          <Card source="gsc" title="Top queries by impressions" subtitle="Last 28 days" wide>
            <DataTable
              caption="Top queries by impressions"
              rows={gsc.data.topQueriesByImpressions}
              columns={[
                { key: "query", label: "Query" },
                { key: "impressions", label: "Impressions", numeric: true, render: (row) => formatNumber(row.impressions) },
                { key: "position", label: "Avg. position", numeric: true, render: (row) => formatPosition(row.position) },
                { key: "clicks", label: "Clicks", numeric: true, render: (row) => formatNumber(row.clicks) },
              ]}
            />
          </Card>
        </>
      )}
    </Section>
  );
}

function BrandSplit({ split }) {
  const total = split.brand.clicks + split.nonBrand.clicks;
  if (!total) return <p className="muted">No clicks from identified queries in this period.</p>;
  const brandShare = split.brand.clicks / total;
  return (
    <div className="split">
      <div className="split-bar" role="img" aria-label={`Branded ${formatPercent(brandShare, 0)}, non-branded ${formatPercent(1 - brandShare, 0)} of clicks`}>
        <span className="split-brand" style={{ width: `${brandShare * 100}%` }} />
        <span className="split-nonbrand" style={{ width: `${(1 - brandShare) * 100}%` }} />
      </div>
      <dl className="split-legend">
        <div>
          <dt>
            <span className="swatch swatch-1" aria-hidden="true" /> Branded
          </dt>
          <dd>
            {formatNumber(split.brand.clicks)} clicks · {formatPercent(brandShare, 0)}
          </dd>
        </div>
        <div>
          <dt>
            <span className="swatch swatch-2" aria-hidden="true" /> Non-branded
          </dt>
          <dd>
            {formatNumber(split.nonBrand.clicks)} clicks · {formatPercent(1 - brandShare, 0)}
          </dd>
        </div>
      </dl>
      <p className="muted small">
        Brand terms: {split.brandTerms.join(", ")}. Covers queries Search Console identifies; it hides rare queries for privacy.
      </p>
    </div>
  );
}

function Preference({ gsc, weekly }) {
  return (
    <Section theme={theme("preference")} sources={["gsc"]}>
      {!gsc.ok ? (
        <SourceError source="gsc" error={gsc.error} />
      ) : (
        <>
          <KpiRow>
            <Kpi source="gsc" label="Clicks" value={formatCompact(gsc.data.current.clicks)} current={gsc.data.current.clicks} previous={gsc.data.previous.clicks} note={rangeNote(gsc.data)} />
            <Kpi source="gsc" label="Click-through rate" value={formatPercent(gsc.data.current.ctr)} current={gsc.data.current.ctr} previous={gsc.data.previous.ctr} />
          </KpiRow>
          <Grid>
            <Card source="gsc" title="Weekly clicks" subtitle="Google Search, last 12 months">
              <TrendChart data={weekly} xKey="week" yKey="clicks" formatValue={formatCompact} formatTooltip={formatNumber} />
            </Card>
            <Card source="gsc" title="Weekly click-through rate" subtitle="Clicks ÷ impressions">
              <TrendChart data={weekly} xKey="week" yKey="ctr" formatValue={(value) => formatPercent(value)} />
            </Card>
          </Grid>
          <Card source="gsc" title="Branded vs non-branded clicks" subtitle="Last 28 days" wide>
            <BrandSplit split={gsc.data.brandSplit} />
          </Card>
        </>
      )}
    </Section>
  );
}

function Relevance({ gsc, ahrefs }) {
  return (
    <Section theme={theme("relevance")} sources={["gsc", "ahrefs"]}>
      {!gsc.ok ? (
        <SourceError source="gsc" error={gsc.error} />
      ) : (
        <Grid>
          <Card source="gsc" title="Top queries by clicks" subtitle="Last 28 days">
            <DataTable
              caption="Top queries by clicks"
              rows={gsc.data.topQueriesByClicks}
              columns={[
                { key: "query", label: "Query", render: (row) => (<>{row.query}{row.branded && <span className="tag">Brand</span>}</>) },
                { key: "clicks", label: "Clicks", numeric: true, render: (row) => formatNumber(row.clicks) },
                { key: "ctr", label: "CTR", numeric: true, render: (row) => formatPercent(row.ctr) },
              ]}
            />
          </Card>
          <Card source="gsc" title="Top pages by clicks" subtitle="Last 28 days">
            <DataTable
              caption="Top pages by clicks"
              rows={gsc.data.topPages}
              columns={[
                { key: "url", label: "Page", className: "url", render: (row) => <PageLink url={row.url} /> },
                { key: "clicks", label: "Clicks", numeric: true, render: (row) => formatNumber(row.clicks) },
                { key: "impressions", label: "Impr.", numeric: true, render: (row) => formatCompact(row.impressions) },
              ]}
            />
          </Card>
        </Grid>
      )}
      {!ahrefs.ok ? (
        <SourceError source="ahrefs" error={ahrefs.error} />
      ) : (
        <Card source="ahrefs" title="Top pages by estimated organic traffic" subtitle="Ahrefs estimate of monthly Google visits, all countries" wide>
          <DataTable
            caption="Top pages by estimated organic traffic"
            rows={ahrefs.data.topPages}
            columns={[
              { key: "url", label: "Page", className: "url", render: (row) => <PageLink url={row.url} /> },
              { key: "traffic", label: "Est. traffic", numeric: true, render: (row) => formatNumber(row.traffic) },
              { key: "keywords", label: "Keywords", numeric: true, render: (row) => formatNumber(row.keywords) },
              { key: "topKeyword", label: "Top keyword", render: (row) => row.topKeyword ?? "–" },
              { key: "topKeywordPosition", label: "Pos.", numeric: true, render: (row) => row.topKeywordPosition ?? "–" },
            ]}
          />
        </Card>
      )}
    </Section>
  );
}

function Authority({ ahrefs, snapshotMode }) {
  if (!ahrefs.ok) {
    return (
      <Section theme={theme("authority")} sources={["ahrefs"]}>
        <SourceError source="ahrefs" error={ahrefs.error} />
      </Section>
    );
  }
  const data = ahrefs.data;
  const firstDr = data.domainRatingHistory[0]?.value;
  const firstRd = data.referringDomainsHistory[0]?.value;
  return (
    <Section theme={theme("authority")} sources={["ahrefs"]}>
      <KpiRow>
        <Kpi source="ahrefs" label="Domain Rating" value={data.domainRating ?? "–"} note={firstDr != null ? `${firstDr} twelve months ago` : null} />
        <Kpi source="ahrefs" label="Referring domains" value={formatNumber(data.backlinks.liveReferringDomains)} note={firstRd != null ? `${formatNumber(firstRd)} twelve months ago` : null} />
        <Kpi source="ahrefs" label="Live backlinks" value={formatCompact(data.backlinks.live)} note={`${formatCompact(data.backlinks.allTime)} found all-time`} />
      </KpiRow>
      <Grid>
        <Card source="ahrefs" title="Domain Rating" subtitle="Monthly, 0–100">
          <TrendChart data={data.domainRatingHistory} xKey="date" yKey="value" xLabel="" formatValue={(value) => value?.toFixed(1)} />
        </Card>
        <Card source="ahrefs" title="Referring domains" subtitle="Monthly">
          <TrendChart data={data.referringDomainsHistory} xKey="date" yKey="value" xLabel="" formatValue={formatCompact} formatTooltip={formatNumber} />
        </Card>
      </Grid>
      {data.unitsUsed != null && snapshotMode !== "sample" && <p className="muted small">This audit used {formatNumber(data.unitsUsed)} Ahrefs API units.</p>}
    </Section>
  );
}

function Accuracy() {
  return (
    <Section theme={theme("accuracy")}>
      <div className="placeholder">
        <strong>Not yet measured.</strong> None of this audit's sources report whether the brand is described correctly. Planned for the full
        reporting stack: compare AI answers and search snippets against a reference description of the brand.
      </div>
    </Section>
  );
}

function SiteHealth({ psi }) {
  if (!psi.ok) {
    return (
      <Section theme={SITE_HEALTH} sources={["psi"]}>
        <SourceError source="psi" error={psi.error} />
      </Section>
    );
  }
  const rows = psi.data.urls.map((url) => {
    const mobile = psi.data.runs.find((run) => run.url === url && run.strategy === "mobile");
    const desktop = psi.data.runs.find((run) => run.url === url && run.strategy === "desktop");
    return { id: url, url, mobile, desktop };
  });
  const failed = psi.data.runs.filter((run) => !run.ok);
  const fieldOf = (row) => row.mobile?.field;
  return (
    <Section theme={SITE_HEALTH} sources={["psi"]}>
      <Card source="psi" title="PageSpeed and Core Web Vitals" subtitle="Lighthouse scores out of 100; real-user Core Web Vitals from the Chrome UX Report (mobile, 75th percentile)" wide>
        <DataTable
          caption="PageSpeed results by page"
          initialRows={rows.length}
          rows={rows}
          columns={[
            { key: "url", label: "Page", className: "url", render: (row) => <PageLink url={row.url} /> },
            { key: "mobile", label: "Mobile", numeric: true, render: (row) => <ScoreBadge score={row.mobile?.scores?.performance} /> },
            { key: "desktop", label: "Desktop", numeric: true, render: (row) => <ScoreBadge score={row.desktop?.scores?.performance} /> },
            { key: "lcp", label: "LCP", numeric: true, render: (row) => <FieldValue value={formatMs(fieldOf(row)?.lcpMs)} category={fieldOf(row)?.lcpCategory} /> },
            { key: "inp", label: "INP", numeric: true, render: (row) => <FieldValue value={formatMs(fieldOf(row)?.inpMs)} category={fieldOf(row)?.inpCategory} /> },
            { key: "cls", label: "CLS", numeric: true, render: (row) => <FieldValue value={formatCls(fieldOf(row)?.cls)} category={fieldOf(row)?.clsCategory} /> },
            {
              key: "source",
              label: "Field data",
              render: (row) => ({ page: "This page", origin: "Whole site", none: "Not enough data" })[row.mobile?.fieldSource] ?? "–",
            },
            { key: "seo", label: "SEO", numeric: true, render: (row) => <ScoreBadge score={row.mobile?.scores?.seo} /> },
            { key: "a11y", label: "Access.", numeric: true, render: (row) => <ScoreBadge score={row.mobile?.scores?.accessibility} /> },
          ]}
        />
        <p className="muted small">
          Lab scores vary a few points between runs. "Whole site" means Google lacked enough visits to this page, so it reports the site's figures.
        </p>
        {failed.length > 0 && (
          <SourceError source="psi" error={failed.map((run) => `${shortUrl(run.url)} (${run.strategy}): ${run.error}`).join(" · ")} />
        )}
      </Card>
    </Section>
  );
}

export function AuditBody({ snapshot }) {
  const { ahrefs, gsc, psi } = snapshot.sources;
  const weekly = gsc.ok ? toWeekly(gsc.data.daily) : [];
  return (
    <>
      <Presence gsc={gsc} weekly={weekly} />
      <Preference gsc={gsc} weekly={weekly} />
      <Relevance gsc={gsc} ahrefs={ahrefs} />
      <Authority ahrefs={ahrefs} snapshotMode={snapshot.mode} />
      <Accuracy />
      <SiteHealth psi={psi} />
    </>
  );
}

export const SECTION_LINKS = [...THEMES, SITE_HEALTH];
