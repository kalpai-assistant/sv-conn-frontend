/**
 * The Supply dashboard's service request charts (SVC-443): volume, the approval
 * breakdown, time to resolution and the top proposed categories. Same shared
 * parts and tokens as the SVC-432 charts.
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  formatResolutionTime,
  resolutionAxis,
  formatPct,
  formatWeek,
  type CategoryBarPoint,
  type RequestWeekPoint,
} from "@/lib/analytics";
import { AXIS, CHART_HEIGHT, COLOR, CURSOR, ChartCard, GRID, LINE_CURSOR, Legend } from "./parts";
import { tooltipFor } from "./tooltip";

// --- Volume ----------------------------------------------------------------------

const volumeTooltip = tooltipFor<RequestWeekPoint>((w) => ({
  title: formatWeek(w.weekStart),
  rows: [{ label: "Requests", value: String(w.created), color: COLOR.c1 }],
}));

export function RequestVolumeChart({ weeks }: { weeks: RequestWeekPoint[] }) {
  return (
    <ChartCard
      title="Requests by week"
      description="Service requests SPs submitted, by the week they were created."
      empty={weeks.every((w) => w.created === 0) ? "No requests in these weeks." : null}
    >
      <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
        <LineChart data={weeks} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="label" {...AXIS} minTickGap={8} />
          <YAxis {...AXIS} width={36} allowDecimals={false} />
          <Tooltip content={volumeTooltip} cursor={LINE_CURSOR} />
          <Line
            type="monotone"
            dataKey="created"
            name="Requests"
            stroke={COLOR.c1}
            strokeWidth={2}
            dot={{ r: 2.5, fill: COLOR.c1, strokeWidth: 0 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

// --- Approval breakdown -------------------------------------------------------------

const approvalTooltip = tooltipFor<RequestWeekPoint>((w) => ({
  title: formatWeek(w.weekStart),
  rows: [
    { label: "Approved", value: String(w.approved), color: COLOR.c2 },
    { label: "Rejected, reason", value: String(w.rejectedWithReason), color: COLOR.c3 },
    {
      label: "Rejected, use existing",
      value: String(w.rejectedWithRecommendation),
      color: COLOR.muted,
    },
    { label: "Approval rate", value: formatPct(w.approvalRate) },
  ],
}));

export function ApprovalBreakdownChart({ weeks }: { weeks: RequestWeekPoint[] }) {
  return (
    <ChartCard
      title="Approvals by week"
      description="How admins resolved requests, by the week they were resolved."
      empty={
        weeks.every((w) => w.resolved === 0) ? "No request was resolved in these weeks." : null
      }
      legend={
        <Legend
          entries={[
            { label: "Approved", color: COLOR.c2 },
            { label: "Rejected with reason", color: COLOR.c3 },
            { label: "Rejected, existing service recommended", color: COLOR.muted },
          ]}
        />
      }
    >
      <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
        <BarChart data={weeks} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="label" {...AXIS} minTickGap={8} />
          <YAxis {...AXIS} width={36} allowDecimals={false} />
          <Tooltip content={approvalTooltip} cursor={CURSOR} />
          <Bar dataKey="approved" name="Approved" stackId="r" fill={COLOR.c2} />
          <Bar
            dataKey="rejectedWithReason"
            name="Rejected with reason"
            stackId="r"
            fill={COLOR.c3}
          />
          <Bar
            dataKey="rejectedWithRecommendation"
            name="Rejected, existing service recommended"
            stackId="r"
            fill={COLOR.muted}
            radius={[3, 3, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

// --- Time to resolution ---------------------------------------------------------------

// One per unit, so the tooltip component is stable across renders. The plotted
// values are in the axis's unit; formatValue turns them back into "12 min" / "3.5 h".
const resolutionTooltips = {
  min: resolutionTooltip(60),
  h: resolutionTooltip(1),
};

function resolutionTooltip(factor: number) {
  const say = (v: number | null) => formatResolutionTime(v === null ? null : v / factor);
  return tooltipFor<RequestWeekPoint>((w) => ({
    title: formatWeek(w.weekStart),
    rows: [
      { label: "p50", value: say(w.p50), color: COLOR.c1 },
      { label: "p90", value: say(w.p90), color: COLOR.c3 },
      { label: "Resolved", value: String(w.resolved) },
    ],
  }));
}

export function ResolutionTimeChart({ weeks }: { weeks: RequestWeekPoint[] }) {
  const axis = resolutionAxis(weeks);
  return (
    <ChartCard
      title="Time to resolution"
      description="Time from submit to the admin's decision, by the week it was resolved. A week with none is a gap."
      empty={
        weeks.every((w) => w.resolved === 0) ? "No request was resolved in these weeks." : null
      }
      legend={
        <Legend
          entries={[
            { label: "p50 (median)", color: COLOR.c1 },
            { label: "p90", color: COLOR.c3 },
          ]}
        />
      }
    >
      <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
        <LineChart data={axis.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="label" {...AXIS} minTickGap={8} />
          <YAxis
            {...AXIS}
            width={56}
            ticks={axis.ticks}
            domain={[0, axis.ticks[axis.ticks.length - 1]]}
            tickFormatter={axis.format}
          />
          <Tooltip content={resolutionTooltips[axis.unit]} cursor={LINE_CURSOR} />
          <Line
            type="monotone"
            dataKey="p50"
            name="p50"
            stroke={COLOR.c1}
            strokeWidth={2}
            dot={{ r: 2.5, fill: COLOR.c1, strokeWidth: 0 }}
            connectNulls={false}
          />
          <Line
            type="monotone"
            dataKey="p90"
            name="p90"
            stroke={COLOR.c3}
            strokeWidth={2}
            dot={{ r: 2.5, fill: COLOR.c3, strokeWidth: 0 }}
            connectNulls={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

// --- Top categories ----------------------------------------------------------------

const categoryTooltip = tooltipFor<CategoryBarPoint>((c) => ({
  title: c.label,
  rows: [{ label: "Requests", value: String(c.count), color: COLOR.c1 }],
}));

const CATEGORY_ROW_PX = 28;

export function TopCategoriesChart({ categories }: { categories: CategoryBarPoint[] }) {
  return (
    <ChartCard
      title="Top proposed categories"
      description="Where SPs asked for new services, by requests created in these weeks. Top 10."
      empty={categories.length === 0 ? "No requests in these weeks." : null}
      minWidth={320}
    >
      <ResponsiveContainer width="100%" height={categories.length * CATEGORY_ROW_PX + 32}>
        <BarChart
          data={categories}
          layout="vertical"
          margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
        >
          <CartesianGrid {...GRID} vertical horizontal={false} />
          <XAxis type="number" {...AXIS} allowDecimals={false} />
          <YAxis type="category" dataKey="label" {...AXIS} width={180} interval={0} />
          <Tooltip content={categoryTooltip} cursor={CURSOR} />
          <Bar dataKey="count" name="Requests" fill={COLOR.c1} radius={[0, 3, 3, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
