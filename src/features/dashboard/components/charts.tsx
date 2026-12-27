"use client";

import { format, parseISO } from "date-fns";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatNumber } from "@/lib/format";
import { EmptyState } from "@/components/shared/empty-state";
import type { Distribution, EmployeeActivityRow, SeriesPoint } from "@/features/dashboard/server/dashboard-service";

export const CHART_COLORS = {
  pass: "#666f4c",
  rework: "#9a5630",
  reject: "#841111",
  ink: "#1a1a1a",
  gold: "#dfbd00",
  grid: "#eadfd8",
  axis: "#7b746c",
  axisLine: "#d9cdbd",
} as const;

const tooltipStyle = {
  backgroundColor: "#ffffff",
  border: "1px solid #1a1a1a",
  borderRadius: "4px",
  fontSize: "12px",
  color: "#1a1a1a",
  boxShadow: "2px 2px 0 0 rgba(26,26,26,0.14)",
};

function shortDate(value: string): string {
  try {
    return format(parseISO(value), "dd MMM");
  } catch {
    return value;
  }
}

function shortMonth(value: string): string {
  const [year, month] = value.split("-");
  if (!year || !month) return value;
  try {
    return format(new Date(Number(year), Number(month) - 1, 1), "MMM yy");
  } catch {
    return value;
  }
}

export function DailyActivityChart({ data }: { data: SeriesPoint[] }) {
  if (data.length === 0) {
    return <EmptyState title="No activity in this range" description="Daily QC quantities appear after records are created." />;
  }
  const chartData = data.map((point) => ({ ...point, label: shortDate(point.date) }));
  return (
    <div className="h-[250px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 6, right: 6, left: -18, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: CHART_COLORS.axisLine }}
            tick={{ fontSize: 11, fill: CHART_COLORS.axis }}
            minTickGap={18}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: CHART_COLORS.axis }}
            width={46}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            labelFormatter={(_, payload) => {
              const first = payload?.[0]?.payload as { date?: string; records?: number } | undefined;
              return first?.date ? `${format(parseISO(first.date), "dd MMM yyyy")} · ${first.records ?? 0} records` : "";
            }}
            formatter={(value, name) => [formatNumber(Number(value ?? 0)), String(name).toUpperCase()]}
          />
          <Legend wrapperStyle={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em" }} />
          <Bar dataKey="pass" name="PASS" stackId="qty" fill={CHART_COLORS.pass} />
          <Bar dataKey="rework" name="REWORK" stackId="qty" fill={CHART_COLORS.rework} />
          <Bar dataKey="reject" name="REJECT" stackId="qty" fill={CHART_COLORS.reject} radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MonthlyTrendsChart({ data }: { data: SeriesPoint[] }) {
  if (data.length === 0) {
    return <EmptyState title="No monthly trends yet" description="Monthly trends appear after records exist in this range." />;
  }
  const chartData = data.map((point) => ({ ...point, label: shortMonth(point.date) }));
  return (
    <div className="h-[250px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: CHART_COLORS.axisLine }} tick={{ fontSize: 11, fill: CHART_COLORS.axis }} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: CHART_COLORS.axis }} width={46} />
          <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [formatNumber(Number(value ?? 0)), String(name).toUpperCase()]} />
          <Legend wrapperStyle={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em" }} />
          <Line type="monotone" dataKey="pass" name="PASS" stroke={CHART_COLORS.pass} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 4 }} />
          <Line type="monotone" dataKey="rework" name="REWORK" stroke={CHART_COLORS.rework} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 4 }} />
          <Line type="monotone" dataKey="reject" name="REJECT" stroke={CHART_COLORS.reject} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DistributionChart({ distribution }: { distribution: Distribution }) {
  const total = distribution.pass + distribution.rework + distribution.reject;
  if (total === 0) {
    return <EmptyState title="No QC quantities yet" description="Quantity distribution appears after records are created." />;
  }
  const items = [
    { name: "PASS", value: distribution.pass, color: CHART_COLORS.pass },
    { name: "REWORK", value: distribution.rework, color: CHART_COLORS.rework },
    { name: "REJECT", value: distribution.reject, color: CHART_COLORS.reject },
  ];
  const chartData = items.filter((item) => item.value > 0);
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row xl:flex-col">
      <div className="h-[190px] w-[190px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              innerRadius={52}
              outerRadius={82}
              paddingAngle={2}
              stroke="#ffffff"
              strokeWidth={2}
            >
              {chartData.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [formatNumber(Number(value ?? 0)), String(name)]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full min-w-0 space-y-2">
        {items.map((item) => (
          <li key={item.name} className="flex items-center justify-between gap-3 border-b border-line pb-2 last:border-0 last:pb-0">
            <span className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-soft">
              <span className="size-2.5 rounded-[2px]" style={{ backgroundColor: item.color }} aria-hidden />
              {item.name}
            </span>
            <span className="tabular text-right text-[13px] font-semibold text-ink">
              {formatNumber(item.value)}
              <span className="ml-1.5 text-[11px] font-medium text-muted">
                {total > 0 ? `${Math.round((item.value / total) * 1000) / 10}%` : "0%"}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EmployeeActivityChart({ data }: { data: EmployeeActivityRow[] }) {
  if (data.length === 0) {
    return <EmptyState title="No employee activity in this range" description="Assign QC operators to see activity by employee." />;
  }
  const chartData = data.slice(0, 8).map((row) => ({
    name: row.name.length > 18 ? `${row.name.slice(0, 17)}…` : row.name,
    records: row.records,
    submitted: row.submitted,
  }));
  return (
    <div className="h-[250px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 0 }} barCategoryGap="24%">
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={CHART_COLORS.grid} />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={{ stroke: CHART_COLORS.axisLine }} tick={{ fontSize: 11, fill: CHART_COLORS.axis }} />
          <YAxis type="category" dataKey="name" width={116} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#3d2f2c" }} />
          <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [formatNumber(Number(value ?? 0)), String(name) === "records" ? "Records" : "Submitted"]} />
          <Bar dataKey="records" name="records" fill={CHART_COLORS.ink} radius={[0, 2, 2, 0]} barSize={14} />
          <Bar dataKey="submitted" name="submitted" fill={CHART_COLORS.gold} radius={[0, 2, 2, 0]} barSize={14} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
