import { useState } from "react";
import { change, formatPercent } from "../format.js";
import { SOURCES } from "../sources.js";

// A small coloured label naming the data source, e.g. "GSC".
export function SourceTag({ source }) {
  const info = SOURCES[source];
  if (!info) return null;
  return (
    <span className={`source-tag source-${source}`} title={`Data from ${info.name}`}>
      <span className="source-dot" aria-hidden="true" />
      {info.label}
    </span>
  );
}

export function Section({ theme, sources = [], children }) {
  return (
    <section className="theme" id={theme.id} aria-labelledby={`${theme.id}-title`}>
      <header className="theme-header">
        <div className="theme-title-row">
          <h2 id={`${theme.id}-title`}>
            {theme.name} <span className="theme-question">{theme.question}</span>
          </h2>
          <span className="source-tags" aria-label="Data sources">
            {sources.length ? (
              sources.map((source) => <SourceTag key={source} source={source} />)
            ) : (
              <span className="source-tag source-none">No source yet</span>
            )}
          </span>
        </div>
        <p className="muted">{theme.summary}</p>
      </header>
      {children}
    </section>
  );
}

export function Card({ title, subtitle, source, children, wide = false }) {
  return (
    <div className={`card${wide ? " card-wide" : ""}`}>
      {(title || source) && (
        <div className="card-title-row">
          {title && <h3>{title}</h3>}
          {source && <SourceTag source={source} />}
        </div>
      )}
      {subtitle && <p className="card-subtitle muted">{subtitle}</p>}
      {children}
    </div>
  );
}

export function Grid({ children }) {
  return <div className="grid">{children}</div>;
}

export function KpiRow({ children }) {
  return <div className="kpi-row">{children}</div>;
}

// A headline number, with its change against the previous period when there is one.
export function Kpi({ label, value, current, previous, lowerIsBetter = false, note, source }) {
  const delta = change(current, previous, { lowerIsBetter });
  return (
    <div className="kpi">
      <div className="card-title-row">
        <div className="kpi-label">{label}</div>
        {source && <SourceTag source={source} />}
      </div>
      <div className="kpi-value">{value}</div>
      {delta && (
        <div className={`kpi-delta ${delta.direction}`}>
          <span aria-hidden="true">{delta.ratio > 0 ? "▲" : delta.ratio < 0 ? "▼" : "■"}</span>{" "}
          {formatPercent(Math.abs(delta.ratio))}{" "}
          <span className="sr-only">{delta.direction === "better" ? "improvement" : delta.direction === "worse" ? "decline" : "no change"}</span>
          <span className="muted">vs previous 28 days</span>
        </div>
      )}
      {note && <div className="kpi-note muted">{note}</div>}
    </div>
  );
}

// Shown in place of a source's content when that source failed in this audit.
export function SourceError({ source, error }) {
  const info = SOURCES[source];
  return (
    <div className="source-error" role="status">
      {info && <SourceTag source={source} />} <strong>{info?.name ?? source} data unavailable in this audit.</strong> <span>{error}</span>
    </div>
  );
}

// A table that shows the first rows and expands on request.
export function DataTable({ columns, rows, initialRows = 10, caption }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? rows : rows.slice(0, initialRows);
  if (!rows.length) return <p className="muted">No rows returned.</p>;
  return (
    <div className="table-wrap">
      <table>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={column.numeric ? "num" : undefined} scope="col">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((row, index) => (
            <tr key={row.id ?? index}>
              {columns.map((column) => (
                <td key={column.key} className={column.numeric ? "num" : column.className}>
                  {column.render ? column.render(row) : row[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > initialRows && (
        <button type="button" className="link-button" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  );
}

// Lighthouse bands: 90+ good, 50–89 needs improvement, under 50 poor.
export function ScoreBadge({ score }) {
  if (score == null) return <span className="muted">–</span>;
  const band = score >= 90 ? "good" : score >= 50 ? "warning" : "poor";
  const label = band === "good" ? "good" : band === "warning" ? "needs improvement" : "poor";
  return (
    <span className={`score score-${band}`} title={label}>
      {score}
      <span className="sr-only"> ({label})</span>
    </span>
  );
}

// Chrome UX Report categories for a real-user metric.
export function FieldValue({ value, category }) {
  if (value == null) return <span className="muted">–</span>;
  const band = category === "FAST" ? "good" : category === "AVERAGE" ? "warning" : category === "SLOW" ? "poor" : null;
  const label = band === "good" ? "good" : band === "warning" ? "needs improvement" : band === "poor" ? "poor" : "";
  return (
    <span className={band ? `field field-${band}` : undefined} title={label}>
      {value}
      {label && <span className="sr-only"> ({label})</span>}
    </span>
  );
}
