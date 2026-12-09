// Small UTC date helpers. All dates are handled as "YYYY-MM-DD" strings.

export function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(date, days) {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

export function addMonths(date, months) {
  const copy = new Date(date.getTime());
  copy.setUTCMonth(copy.getUTCMonth() + months);
  return copy;
}

export function snapshotId(date) {
  // Safe for use in a blob key and a URL: 2026-12-09T15-46-00Z
  return date.toISOString().slice(0, 19).replace(/:/g, "-") + "Z";
}
