const integer = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 });
const oneDecimal = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const dash = "–";

export function formatNumber(value) {
  if (value == null || Number.isNaN(value)) return dash;
  return integer.format(value);
}

export function formatCompact(value) {
  if (value == null || Number.isNaN(value)) return dash;
  return Math.abs(value) < 10_000 ? integer.format(value) : compact.format(value);
}

export function formatPercent(ratio, digits = 1) {
  if (ratio == null || Number.isNaN(ratio)) return dash;
  return `${(ratio * 100).toFixed(digits)}%`;
}

export function formatPosition(value) {
  if (value == null || Number.isNaN(value)) return dash;
  return oneDecimal.format(value);
}

export function formatMs(ms) {
  if (ms == null) return dash;
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

export function formatCls(value) {
  if (value == null) return dash;
  return value.toFixed(2);
}

export function formatDate(iso, options = { day: "numeric", month: "short", year: "numeric" }) {
  if (!iso) return dash;
  return new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
}

export function formatDateTime(iso) {
  if (!iso) return dash;
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// Path only, for compact table cells: https://www.x.com/a/b/ -> /a/b/
export function shortUrl(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}` || "/";
  } catch {
    return url;
  }
}

// Relative change between two values. For "lower is better" metrics such as
// average position, a fall is reported as an improvement.
export function change(current, previous, { lowerIsBetter = false } = {}) {
  if (current == null || previous == null || previous === 0) return null;
  const ratio = (current - previous) / Math.abs(previous);
  const improved = lowerIsBetter ? ratio < 0 : ratio > 0;
  return { ratio, direction: ratio === 0 ? "flat" : improved ? "better" : "worse" };
}
