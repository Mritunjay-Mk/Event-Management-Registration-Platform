import { lazy, Suspense, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2 } from "lucide-react";

const DotGrid = lazy(() => import("@/components/DotGrid"));
const ShinyText = lazy(() => import("@/components/ShinyText"));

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

interface AuthHeroPanelProps {
  badge: string;
  headline: string;
  accentWord: string;
  subheadline: string;
}

export function AuthHeroPanel({
  badge,
  headline,
  accentWord,
  subheadline,
}: AuthHeroPanelProps) {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <aside className="relative hidden overflow-hidden bg-slate-950 p-10 text-slate-100 lg:flex lg:flex-col lg:justify-between">
      <div className="pointer-events-none absolute inset-0 opacity-60">
        <Suspense fallback={null}>
          <DotGrid
            dotSize={3}
            gap={22}
            baseColor="#334155"
            activeColor="#818cf8"
            proximity={120}
            strength={0.65}
            opacity={0.75}
            intro={!reducedMotion}
            mouseInteraction={!reducedMotion}
            clickShock={false}
            paused={reducedMotion}
          />
        </Suspense>
      </div>

      <div className="relative z-10 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <CalendarDays className="h-5 w-5" />
        </div>
        <span className="text-base font-semibold tracking-tight text-white">
          EventCraft
        </span>
      </div>

      <div className="relative z-10 max-w-md space-y-5">
        <span className="inline-flex items-center rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 text-xs font-medium text-indigo-300">
          {badge}
        </span>
        <h2 className="text-3xl font-semibold leading-tight tracking-tight text-white">
          {headline}{" "}
          <Suspense fallback={<span className="text-indigo-300">{accentWord}</span>}>
            <ShinyText
              text={accentWord}
              color="#c7d2fe"
              shineColor="#ffffff"
              speed={3}
              delay={1.5}
              disabled={reducedMotion}
            />
          </Suspense>
        </h2>
        <p className="text-sm leading-relaxed text-slate-300">{subheadline}</p>
        <ul className="space-y-2.5 pt-2 text-sm text-slate-300">
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-400" />
            Custom event landing pages &amp; dynamic registration forms
          </li>
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-400" />
            Atomic free ticket categories with capacity enforcement
          </li>
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-400" />
            Built-in attendee CRM across every event you host
          </li>
        </ul>
      </div>

      <p className="relative z-10 text-xs text-slate-400">
        Designed for fast event launches and clean attendee operations.
      </p>
    </aside>
  );
}
