import { BarChart3, Ticket } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EventAnalyticsDto } from "@ems/shared";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface EventAnalyticsChartsProps {
  analytics?: EventAnalyticsDto;
  isLoading: boolean;
}

function formatTrendDayLabel(yyyyMmDd: string): string {
  const parsed = new Date(`${yyyyMmDd}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return yyyyMmDd;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(parsed);
}

export default function EventAnalyticsCharts({
  analytics,
  isLoading,
}: EventAnalyticsChartsProps) {
  const ticketData =
    analytics?.ticketBreakdown.map((tier) => ({
      name: tier.name,
      Registered: tier.registeredCount,
      Remaining: tier.remainingSeats,
    })) ?? [];

  const trendData =
    analytics?.dailyTrend.map((point) => ({
      day: formatTrendDayLabel(point.date),
      Registrations: point.count,
    })) ?? [];

  return (
    <section className="grid gap-6 lg:grid-cols-2">
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Ticket className="h-4 w-4 text-primary" />
            Ticket Tier Distribution
          </CardTitle>
          <CardDescription>
            Registered vs remaining seats across ticket categories
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-60 w-full rounded-lg" />
          ) : ticketData.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-lg border border-dashed bg-slate-50/70 px-4 text-center text-xs text-slate-500">
              No ticket categories configured yet. Add ticket tiers in Step 3 of
              the event wizard.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={ticketData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: "#475569" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: "#475569" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      borderColor: "#e2e8f0",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="Registered"
                    stackId="seats"
                    fill="#4f46e5"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="Remaining"
                    stackId="seats"
                    fill="#e2e8f0"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="h-4 w-4 text-primary" />
            Daily Registrations Trend (IST)
          </CardTitle>
          <CardDescription>
            Sign-up momentum across active registration days
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-60 w-full rounded-lg" />
          ) : trendData.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-lg border border-dashed bg-slate-50/70 px-4 text-center text-xs text-slate-500">
              Daily signup charts will appear once attendees start registering.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={trendData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="regGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 12, fill: "#475569" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: "#475569" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      borderColor: "#e2e8f0",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="Registrations"
                    stroke="#4f46e5"
                    strokeWidth={2}
                    fill="url(#regGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
