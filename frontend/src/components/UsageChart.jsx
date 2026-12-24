import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

const DEFAULT_USAGE_DATA = [
  { date: 'Day -6', requests: 120 },
  { date: 'Day -5', requests: 210 },
  { date: 'Day -4', requests: 175 },
  { date: 'Day -3', requests: 340 },
  { date: 'Day -2', requests: 290 },
  { date: 'Day -1', requests: 410 },
  { date: 'Today', requests: 385 },
];

export default function UsageChart({ data = DEFAULT_USAGE_DATA }) {
  const chartData = Array.isArray(data) && data.length > 0 ? data : DEFAULT_USAGE_DATA;

  return (
    <div style={{ width: '100%', height: 280 }} aria-label="7-day API usage chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis dataKey="date" tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} />
          <Tooltip />
          <Area
            type="monotone"
            dataKey="requests"
            stroke="var(--primary, #2563eb)"
            fill="var(--primary, #2563eb)"
            fillOpacity={0.18}
            strokeWidth={2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
