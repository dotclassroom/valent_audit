// Rolls daily Search Console rows up into Monday-starting weeks.
// Partial weeks at either end are dropped so they don't read as a dip.

function weekStart(isoDay) {
  const date = new Date(`${isoDay}T00:00:00Z`);
  const offset = (date.getUTCDay() + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

export function toWeekly(daily = []) {
  const weeks = new Map();
  for (const day of daily) {
    const key = weekStart(day.date);
    const week = weeks.get(key) ?? { week: key, days: 0, clicks: 0, impressions: 0, weightedPosition: 0 };
    week.days += 1;
    week.clicks += day.clicks;
    week.impressions += day.impressions;
    week.weightedPosition += day.position * day.impressions;
    weeks.set(key, week);
  }
  return [...weeks.values()]
    .filter((week) => week.days === 7)
    .sort((a, b) => a.week.localeCompare(b.week))
    .map(({ week, clicks, impressions, weightedPosition }) => ({
      week,
      clicks,
      impressions,
      ctr: impressions ? clicks / impressions : null,
      position: impressions ? weightedPosition / impressions : null,
    }));
}
