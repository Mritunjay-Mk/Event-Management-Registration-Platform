import { lazy, Suspense, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Sparkles,
  Ticket,
  Video,
} from "lucide-react";
import {
  getOptimizedImageUrl,
  getRegistrationAvailability,
  LANDING_FONT_CSS_MAP,
  type EventDto,
  type LandingTemplate,
  type TicketCategoryDto,
} from "@ems/shared";
import { DynamicRegistrationForm } from "@/components/forms/DynamicRegistrationForm";
import { EventSectionsList } from "@/components/landing/EventSectionsList";
import { Badge } from "@/components/ui/badge";

const DotGrid = lazy(() => import("@/components/DotGrid"));
const ShinyText = lazy(() => import("@/components/ShinyText"));

interface EventLandingPageProps {
  event: EventDto;
  tickets: TicketCategoryDto[];
  mode: "preview" | "public";
  template?: LandingTemplate;
  isSubmitting?: boolean;
  registrationError?: string | null;
  otpStep?: ReactNode;
  onRegisterSubmit?: (payload: {
    ticketCategoryId?: string;
    quantity: number;
    answers: Record<string, unknown>;
  }) => void | Promise<void>;
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

function formatEventDate(iso: string | null): string {
  if (!iso) return "Date TBD";
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(media.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

export function EventLandingPage({
  event,
  tickets,
  mode,
  template,
  isSubmitting = false,
  registrationError = null,
  otpStep = null,
  onRegisterSubmit,
}: EventLandingPageProps) {
  const reducedMotion = usePrefersReducedMotion();
  const { landingPage } = event;
  const activeTemplate = template ?? landingPage.template ?? "classic";
  const primaryColor = landingPage.theme?.primaryColor || "#4f46e5";
  const bgColor = landingPage.theme?.bgColor || "#ffffff";
  const fontKey =
    (landingPage.theme?.fontFamily as keyof typeof LANDING_FONT_CSS_MAP) ||
    "Inter";
  const fontFamilyCss =
    LANDING_FONT_CSS_MAP[fontKey] ?? LANDING_FONT_CSS_MAP.Inter;
  const darkBg = isDarkHex(bgColor);

  const availability = getRegistrationAvailability(event, tickets);
  const heroHeading = landingPage.heroHeading || event.name;
  const heroSubheading = landingPage.heroSubheading || event.category;

  const rootStyle = {
    "--event-primary": primaryColor,
    "--event-bg": bgColor,
    "--event-font": fontFamilyCss,
    backgroundColor: bgColor,
    fontFamily: "var(--event-font)",
  } as CSSProperties;

  const registrationCard = (
    <aside
      id="register"
      className={`rounded-2xl border p-6 shadow-sm ${
        darkBg ? "border-slate-800 bg-slate-900 text-white" : "bg-white text-slate-900"
      }`}
    >
      <div className="mb-4 flex items-center justify-between gap-2 border-b pb-3">
        <div className="flex items-center gap-2">
          <Ticket className="h-5 w-5" style={{ color: primaryColor }} />
          <h2 className="text-lg font-semibold">
            {tickets.some((ticket) => (ticket.price ?? 0) > 0)
              ? "Register for Event"
              : "Register for Free"}
          </h2>
        </div>
        {availability.totalSeatsRemaining !== null && (
          <Badge variant="secondary" className="tabular-nums text-xs">
            {availability.totalSeatsRemaining} seats left
          </Badge>
        )}
      </div>

      {mode === "preview" && (
        <div className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
          Preview Mode: {availability.message}
        </div>
      )}

      {mode === "public" && !availability.isOpen ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">Registration Unavailable</p>
              <p className="mt-0.5 text-xs">{availability.message}</p>
            </div>
          </div>

          {tickets.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500">Ticket Tiers</p>
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                >
                  <span className="font-medium">{t.name}</span>
                  <span className="text-slate-500">
                    {t.remainingSeats === 0
                      ? "Sold out"
                      : `${t.remainingSeats} left`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {otpStep}

          <div className={otpStep ? "hidden" : "space-y-4"}>
            {registrationError && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-red-50 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{registrationError}</span>
              </div>
            )}

            {tickets.length === 0 ? (
              <p className="text-xs text-slate-500">
                Add at least one ticket category in Step 3 to enable ticket selection.
              </p>
            ) : null}

            <DynamicRegistrationForm
              fields={event.formFields}
              ticketCategories={tickets}
              mode={mode}
              isSubmitting={isSubmitting}
              onSubmitValues={onRegisterSubmit}
            />
          </div>
        </div>
      )}
    </aside>
  );

  if (activeTemplate === "modern") {
    return (
      <div style={rootStyle} className="min-h-screen">
        <header className="relative overflow-hidden bg-slate-950 text-white">
          <div className="pointer-events-none absolute inset-0 opacity-60">
            <Suspense fallback={null}>
              <DotGrid
                dotSize={3}
                gap={24}
                baseColor="#334155"
                activeColor={primaryColor}
                proximity={120}
                strength={0.55}
                opacity={0.7}
                intro={!reducedMotion}
                mouseInteraction={!reducedMotion}
                clickShock={false}
                paused={reducedMotion}
              />
            </Suspense>
          </div>

          <div className="relative z-10 mx-auto max-w-6xl px-6 py-12 lg:py-16">
            <div className="mb-10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {event.logoUrl && (
                  <img
                    src={getOptimizedImageUrl(event.logoUrl, 128)}
                    alt={event.name}
                    width={40}
                    height={40}
                    loading="lazy"
                    className="h-10 w-10 rounded-lg border border-slate-800 object-cover"
                  />
                )}
                <span className="text-sm font-semibold tracking-tight text-white">
                  {event.organizer.name || event.name}
                </span>
              </div>

              <a
                href="#register"
                className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
                style={{ backgroundColor: primaryColor }}
              >
                Register Now
              </a>
            </div>

            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 text-xs font-medium text-slate-200">
                  <Sparkles className="h-3.5 w-3.5" style={{ color: primaryColor }} />
                  {event.category}
                </div>

                <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
                  <Suspense fallback={<span>{heroHeading}</span>}>
                    <ShinyText
                      text={heroHeading}
                      color="#f8fafc"
                      shineColor={primaryColor}
                      speed={3.5}
                      delay={2}
                      disabled={reducedMotion}
                    />
                  </Suspense>
                </h1>

                {heroSubheading && (
                  <p className="max-w-xl text-base leading-relaxed text-slate-300">
                    {heroSubheading}
                  </p>
                )}

                <div className="flex flex-wrap gap-4 text-sm text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" style={{ color: primaryColor }} />
                    {formatEventDate(event.date)}
                  </span>
                  {event.startTime && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4" style={{ color: primaryColor }} />
                      {event.startTime} - {event.endTime} IST
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    {event.mode === "online" ? (
                      <>
                        <Video className="h-4 w-4" style={{ color: primaryColor }} />
                        Online Event
                      </>
                    ) : (
                      <>
                        <MapPin className="h-4 w-4" style={{ color: primaryColor }} />
                        {event.venue || "In Person"}
                      </>
                    )}
                  </span>
                </div>

                {landingPage.highlights.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {landingPage.highlights.map((item, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-xs text-slate-200"
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5"
                          style={{ color: primaryColor }}
                        />
                        {item}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {event.bannerUrl && (
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-xl lg:col-span-5">
                  <img
                    src={getOptimizedImageUrl(event.bannerUrl, 1000)}
                    alt={`${event.name} banner`}
                    width={1000}
                    height={560}
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-6 py-12">
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <EventSectionsList
                sections={landingPage.sections}
                primaryColor={primaryColor}
                isDarkBg={darkBg}
                template="modern"
              />
            </div>
            <div className="lg:col-span-5">
              <div className="lg:sticky lg:top-6">{registrationCard}</div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div style={rootStyle} className="min-h-screen">
      <header
        className={`border-b ${
          darkBg ? "border-slate-800 text-white" : "bg-white/95 text-slate-900"
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            {event.logoUrl && (
              <img
                src={getOptimizedImageUrl(event.logoUrl, 128)}
                alt={event.name}
                width={36}
                height={36}
                loading="lazy"
                className="h-9 w-9 rounded-lg border object-cover"
              />
            )}
            <div>
              <p className="text-sm font-semibold">{event.name}</p>
              <p
                className={`text-xs ${
                  darkBg ? "text-slate-400" : "text-slate-500"
                }`}
              >
                Hosted by {event.organizer.name || "Organizer"}
              </p>
            </div>
          </div>

          <a
            href="#register"
            className="rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
            style={{ backgroundColor: primaryColor }}
          >
            Register
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        {event.bannerUrl && (
          <div className="overflow-hidden rounded-2xl border bg-slate-100 shadow-sm">
            <img
              src={getOptimizedImageUrl(event.bannerUrl, 1400)}
              alt={`${event.name} banner`}
              width={1400}
              height={540}
              loading="lazy"
              className="aspect-[16/6] w-full object-cover"
            />
          </div>
        )}

        <section className="space-y-4">
          <Badge
            variant="outline"
            style={{ borderColor: primaryColor, color: primaryColor }}
          >
            {event.category}
          </Badge>
          <h1
            className={`text-3xl font-bold tracking-tight sm:text-4xl ${
              darkBg ? "text-white" : "text-slate-900"
            }`}
          >
            {heroHeading}
          </h1>
          {heroSubheading && (
            <p
              className={`max-w-2xl text-base ${
                darkBg ? "text-slate-300" : "text-slate-600"
              }`}
            >
              {heroSubheading}
            </p>
          )}

          <div
            className={`flex flex-wrap gap-4 text-sm ${
              darkBg ? "text-slate-300" : "text-slate-600"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-4 w-4" style={{ color: primaryColor }} />
              {formatEventDate(event.date)}
            </span>
            {event.startTime && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4" style={{ color: primaryColor }} />
                {event.startTime} - {event.endTime} IST
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              {event.mode === "online" ? (
                <>
                  <Video className="h-4 w-4" style={{ color: primaryColor }} />
                  Online Event
                </>
              ) : (
                <>
                  <MapPin className="h-4 w-4" style={{ color: primaryColor }} />
                  {event.venue || "Offline"}
                </>
              )}
            </span>
          </div>

          {landingPage.highlights.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {landingPage.highlights.map((item, idx) => (
                <span
                  key={idx}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                    darkBg
                      ? "border-slate-700 bg-slate-900 text-slate-200"
                      : "bg-slate-50 text-slate-700"
                  }`}
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5"
                    style={{ color: primaryColor }}
                  />
                  {item}
                </span>
              ))}
            </div>
          )}
        </section>

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <EventSectionsList
              sections={landingPage.sections}
              primaryColor={primaryColor}
              isDarkBg={darkBg}
              template="classic"
            />
          </div>
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-6">{registrationCard}</div>
          </div>
        </div>
      </main>
    </div>
  );
}
