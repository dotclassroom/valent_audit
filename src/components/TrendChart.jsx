import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate } from "../format.js";

// A single-series line chart over time. One series, so the card title names it
// and there is no legend. Hover shows the exact value for each point.
export function TrendChart({ data, xKey, yKey, formatValue, formatTooltip, xLabel = "Week of", reversed = false, height = 200, domain }) {
  if (!data?.length) return <p className="muted">No data for this period.</p>;

  const formatTick = (iso) => formatDate(iso, { month: "short", year: "2-digit" });

  return (
    <div className="chart" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" strokeWidth={1} />
          <XAxis
            dataKey={xKey}
            tickFormatter={formatTick}
            tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: "var(--grid)" }}
            minTickGap={36}
          />
          <YAxis
            tickFormatter={formatValue}
            tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={52}
            reversed={reversed}
            domain={domain ?? ["auto", "auto"]}
            allowDecimals
          />
          <Tooltip
            cursor={{ stroke: "var(--text-secondary)", strokeWidth: 1 }}
            content={({ active, payload, label }) =>
              active && payload?.length ? (
                <div className="chart-tooltip">
                  <div className="muted">{xLabel ? `${xLabel} ${formatDate(label)}` : formatDate(label, { month: "long", year: "numeric" })}</div>
                  <strong>{(formatTooltip ?? formatValue)(payload[0].value)}</strong>
                </div>
              ) : null
            }
          />
          <Line
            type="monotone"
            dataKey={yKey}
            stroke="var(--series-1)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            activeDot={{ r: 5, fill: "var(--series-1)", stroke: "var(--surface)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
