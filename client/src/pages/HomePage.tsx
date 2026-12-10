import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  CalendarDays,
  CreditCard,
  Layers,
  Mail,
  MessageCircle,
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
import { useAuthMe } from "@/hooks/useAuth";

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
  {
    title: "Secure Paid Registration",
    description:
      "Set INR ticket prices, accept Razorpay payments, verify payment signatures on the server, and protect bookings from duplicate charges.",
    icon: CreditCard,
  },
  {
    title: "Consent-Based Email Campaigns",
    description:
      "Prepare campaign drafts, send only to opted-in contacts, and include unsubscribe controls in every marketing email.",
    icon: Mail,
  },
  {
    title: "EventCraft AI Assistant",
    description:
      "Help guests find and book tickets, and help organizers manage their own events with English, Hindi, Hinglish, and voice input.",
    icon: MessageCircle,
  },
  {
    title: "Organization-Taught Answers",
    description:
      "Review answers from conversations and save useful guidance for your organization. New pages are picked up when you visit them.",
    icon: BrainCircuit,
  },
] as const;

export default function HomePage() {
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
            Create customizable event sites, manage free and paid tickets,
            verify Razorpay payments, issue scannable QR passes, and grow your
            attendee community with built-in CRM, campaigns, and AI assistance.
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
