import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Layers,
  Palette,
  QrCode,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthMe } from "@/hooks/useAuth";
import { useHealth } from "@/hooks/useHealth";

const PLATFORM_CAPABILITIES = [
  {
    title: "6-Step Event Wizard",
    description:
      "Configure core event metadata, Cloudinary banners/logos, ticket capacities, registration windows, and custom attendee forms.",
    icon: Layers,
  },
  {
    title: "Branded Public Landing Pages",
    description:
      "Launch Classic or Modern event pages with custom hex colors, fonts, schedules, speakers, sponsors, venues, and FAQs.",
    icon: Palette,
  },
  {
    title: "Atomic Seat Protection",
    description:
      "Concurrency-safe ticket allocation prevents overbooking alongside duplicate-email guards and server-side window checks.",
    icon: ShieldCheck,
  },
  {
    title: "QR Passes & Email Delivery",
    description:
      "Deliver instant ticket confirmation pages with scannable downloadable QR passes and transactional HTML emails.",
    icon: QrCode,
  },
  {
    title: "Live Analytics & CSV Export",
    description:
      "Track real-time seat fill rates, IST signup trends via Recharts, custom form responses, and formula-safe CSV exports.",
    icon: BarChart3,
  },
  {
    title: "Organization CRM",
    description:
      "Automatically sync attendees across events with pipeline statuses, custom tags, organizer notes, and event history.",
    icon: Users,
  },
] as const;

export default function HomePage() {
  const { isLoading, isError } = useHealth();
  const { data: currentOrg } = useAuthMe();

  return (
    <div className="min-h-screen bg-slate-50/70">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-slate-900">
                EventCraft
              </span>
              <p className="text-xs text-slate-500">
                Event Management &amp; Registration Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isLoading ? (
              <Skeleton className="h-6 w-24 rounded-full" />
            ) : isError ? (
              <Badge variant="destructive">Service Offline</Badge>
            ) : (
              <Badge
                variant="secondary"
                className="gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                System Online
              </Badge>
            )}

            {currentOrg ? (
              <Button asChild size="sm">
                <Link to="/dashboard">
                  Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/signup">Get started</Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-14 px-6 py-14">
        <section className="mx-auto max-w-3xl space-y-5 text-center">
          <Badge
            variant="outline"
            className="border-primary/30 bg-accent font-medium text-primary"
          >
            Built for Event Organizers &amp; Communities
          </Badge>
          <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Design event pages, capture registrations, and manage your CRM in
            one workspace.
          </h1>
          <p className="mx-auto max-w-2xl text-base leading-relaxed text-slate-600">
            Create customizable public event sites, enforce concurrency-safe
            free ticket caps, issue scannable QR passes, and track every attendee
            across events.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button asChild size="lg">
              <Link to={currentOrg ? "/dashboard" : "/signup"}>
                {currentOrg ? "Open Dashboard" : "Create Organization"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            {currentOrg ? (
              <Button asChild variant="outline" size="lg">
                <Link to="/dashboard/events/new">Create Event</Link>
              </Button>
            ) : (
              <Button asChild variant="outline" size="lg">
                <Link to="/login">Organizer Sign In</Link>
              </Button>
            )}
          </div>
        </section>

        <section
          aria-label="Platform capabilities"
          className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {PLATFORM_CAPABILITIES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title} className="shadow-sm">
                <CardHeader className="pb-2">
                  <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <CardTitle className="text-base">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm leading-relaxed text-slate-600">
                  {feature.description}
                </CardContent>
              </Card>
            );
          })}
        </section>
      </main>
    </div>
  );
}
