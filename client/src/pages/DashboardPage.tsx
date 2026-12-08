import {
  AlertCircle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  History,
  MapPin,
  Plus,
  RefreshCw,
  Ticket,
  UserCheck,
  Users,
  Video,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardStats } from "@/hooks/useDashboard";
import { useAuthStore } from "@/stores/authStore";

function formatDisplayDate(iso: string | null): string {
  if (!iso) return "Date TBD";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Card key={index} className="shadow-sm">
            <CardHeader className="pb-2">
              <Skeleton className="h-4 w-24" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-sm">
          <CardHeader>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-56" />
          </CardHeader>
          <CardContent className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-16 w-full rounded-lg" />
            ))}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-4 w-56" />
          </CardHeader>
          <CardContent className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-16 w-full rounded-lg" />
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const STATUS_BADGE_CLASS: Record<string, string> = {
  published: "border-emerald-200 bg-emerald-50 text-emerald-700",
  draft: "border-slate-200 bg-slate-100 text-slate-700",
  unpublished: "border-amber-200 bg-amber-50 text-amber-700",
  cancelled: "border-red-200 bg-red-50 text-red-700",
};

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch, isFetching } =
    useDashboardStats();

  const handleCreateEventClick = () => {
    navigate("/dashboard/events/new");
  };

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (isError || !data) {
    return (
      <Card className="mx-auto max-w-lg border-destructive/30 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg text-destructive">
            <AlertCircle className="h-5 w-5" />
            Unable to load dashboard
          </CardTitle>
          <CardDescription>
            {error instanceof Error
              ? error.message
              : "We could not fetch your organization metrics."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const statCards = [
    {
      label: "Total Events",
      value: data.counts.totalEvents,
      icon: Calendar,
      hint: "All created events",
    },
    {
      label: "Active Events",
      value: data.counts.activeEvents,
      icon: CheckCircle2,
      hint: "Currently published",
    },
    {
      label: "Total Registrations",
      value: data.counts.totalRegistrations,
      icon: Users,
      hint: "Across all events",
    },
    {
      label: "Upcoming Events",
      value: data.counts.upcomingEvents,
      icon: CalendarClock,
      hint: "Today & later (IST)",
    },
    {
      label: "Past Events",
      value: data.counts.pastEvents,
      icon: History,
      hint: "Completed dates",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Welcome back{user?.name ? `, ${user.name}` : ""}
          </h2>
          <p className="text-sm text-slate-600">
            Track your events, active registrations, and latest attendee sign-ups.
          </p>
        </div>

        <Button onClick={handleCreateEventClick}>
          <Plus className="h-4 w-4" />
          Create Event
        </Button>
      </div>

      <section
        aria-label="Organization metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs font-medium text-slate-600">
                  {stat.label}
                </CardDescription>
                <Icon className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums text-slate-900">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{stat.hint}</p>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Upcoming Events</CardTitle>
            <CardDescription>
              Next scheduled events for your organization
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.upcomingEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-slate-50/70 px-6 py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-primary">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  No upcoming events yet
                </h3>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Create your first event to design a public landing page, set free ticket
                  categories, and start collecting registrations.
                </p>
                <Button size="sm" className="mt-4" onClick={handleCreateEventClick}>
                  <Plus className="h-4 w-4" />
                  Create Event
                </Button>
              </div>
            ) : (
              <ul className="space-y-3">
                {data.upcomingEvents.map((event) => (
                  <li
                    key={event.id}
                    className="flex items-start justify-between gap-4 rounded-lg border bg-white p-3.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/dashboard/events/${event.id}`}
                          className="truncate text-sm font-medium text-slate-900 hover:text-primary hover:underline"
                        >
                          {event.name}
                        </Link>
                        <Badge
                          variant="outline"
                          className={`capitalize text-[11px] ${
                            STATUS_BADGE_CLASS[event.status] ?? ""
                          }`}
                        >
                          {event.status}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>
                          {formatDisplayDate(event.date)}
                          {event.startTime ? ` · ${event.startTime} IST` : ""}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          {event.mode === "online" ? (
                            <>
                              <Video className="h-3.5 w-3.5" />
                              Online
                            </>
                          ) : (
                            <>
                              <MapPin className="h-3.5 w-3.5" />
                              {event.venue || "Offline"}
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums text-slate-900">
                        {event.registrationsCount}
                      </p>
                      <p className="text-[11px] text-slate-500">registered</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Recent Registrations
            </CardTitle>
            <CardDescription>
              Latest participants registered across your events
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentRegistrations.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-slate-50/70 px-6 py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-primary">
                  <UserCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  No registrations yet
                </h3>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Once you publish an event and share its public link, the latest attendee
                  sign-ups will appear here in real time.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {data.recentRegistrations.map((reg) => (
                  <li
                    key={reg.id}
                    className="flex items-start justify-between gap-4 rounded-lg border bg-white p-3.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {reg.name}
                        </p>
                        <Badge variant="secondary" className="gap-1 text-[11px]">
                          <Ticket className="h-3 w-3" />
                          {reg.ticketCategoryName}
                        </Badge>
                      </div>
                      <p className="truncate text-xs text-slate-500">{reg.email}</p>
                      <p className="truncate text-xs text-slate-500">
                        Event:{" "}
                        <Link
                          to={`/dashboard/events/${reg.eventId}`}
                          className="text-slate-700 hover:text-primary hover:underline"
                        >
                          {reg.eventName}
                        </Link>
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-mono text-xs font-medium text-slate-700">
                        {reg.registrationId}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {formatDisplayDate(reg.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
