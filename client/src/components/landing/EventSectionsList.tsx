import { ChevronDown, Clock, HelpCircle, Mail, MapPin, Phone, User } from "lucide-react";
import {
  getOptimizedImageUrl,
  type AboutSectionContent,
  type ContactSectionContent,
  type FaqsSectionContent,
  type LandingSectionDto,
  type LandingTemplate,
  type ScheduleSectionContent,
  type SpeakersSectionContent,
  type SponsorsSectionContent,
  type VenueSectionContent,
} from "@ems/shared";

interface EventSectionsListProps {
  sections: LandingSectionDto[];
  primaryColor: string;
  isDarkBg: boolean;
  template: LandingTemplate;
}

export function EventSectionsList({
  sections,
  primaryColor,
  isDarkBg,
  template,
}: EventSectionsListProps) {
  const visibleSections = [...sections]
    .filter((section) => section.visible)
    .sort((a, b) => a.order - b.order);

  const cardClass =
    template === "modern"
      ? isDarkBg
        ? "rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
        : "rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm"
      : isDarkBg
        ? "rounded-xl border border-slate-800 bg-slate-900/50 p-6"
        : "rounded-xl border bg-white p-6 shadow-sm";

  const headingClass = isDarkBg ? "text-white" : "text-slate-900";
  const bodyClass = isDarkBg ? "text-slate-300" : "text-slate-600";
  const subCardClass = isDarkBg
    ? "border-slate-800 bg-slate-950/60"
    : "border-slate-200 bg-slate-50/70";

  if (visibleSections.length === 0) {
    return null;
  }

  return (
    <div className="space-y-6">
      {visibleSections.map((section) => {
        const content = (section.content ?? {}) as Record<string, unknown>;

        return (
          <section key={section.id} className={cardClass}>
            <div className="mb-4 flex items-center gap-2.5">
              <span
                className="h-5 w-1 rounded-full"
                style={{ backgroundColor: primaryColor }}
                aria-hidden="true"
              />
              <h2 className={`text-xl font-semibold tracking-tight ${headingClass}`}>
                {section.title}
              </h2>
            </div>

            {section.type === "about" && (
              <p className={`whitespace-pre-line text-sm leading-relaxed ${bodyClass}`}>
                {(content as unknown as AboutSectionContent).body ||
                  "Details for this event will be updated soon."}
              </p>
            )}

            {section.type === "schedule" && (
              <ol className="space-y-3">
                {((content as unknown as ScheduleSectionContent).items ?? []).map(
                  (item, index) => (
                    <li
                      key={index}
                      className={`flex flex-col gap-1.5 rounded-lg border p-3.5 sm:flex-row sm:items-start sm:gap-4 ${subCardClass}`}
                    >
                      <span
                        className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold"
                        style={{ color: primaryColor }}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {item.time || "TBD"}
                      </span>
                      <div className="space-y-0.5">
                        <p className={`text-sm font-semibold ${headingClass}`}>
                          {item.title || "Session"}
                        </p>
                        {item.desc && (
                          <p className={`text-xs leading-relaxed ${bodyClass}`}>
                            {item.desc}
                          </p>
                        )}
                      </div>
                    </li>
                  )
                )}
              </ol>
            )}

            {section.type === "speakers" && (
              <div className="grid gap-4 sm:grid-cols-2">
                {((content as unknown as SpeakersSectionContent).items ?? []).map(
                  (speaker, index) => (
                    <div
                      key={index}
                      className={`flex items-center gap-3.5 rounded-lg border p-3.5 ${subCardClass}`}
                    >
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-slate-100 text-slate-400">
                        {speaker.photo ? (
                          <img
                            src={getOptimizedImageUrl(speaker.photo, 160)}
                            alt={speaker.name || "Speaker"}
                            width={56}
                            height={56}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="h-6 w-6" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className={`truncate text-sm font-semibold ${headingClass}`}>
                          {speaker.name || "Guest Speaker"}
                        </p>
                        {speaker.role && (
                          <p className={`truncate text-xs ${bodyClass}`}>
                            {speaker.role}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                )}
              </div>
            )}

            {section.type === "sponsors" && (
              <div className="grid gap-3 sm:grid-cols-3">
                {((content as unknown as SponsorsSectionContent).items ?? []).map(
                  (sponsor, index) => (
                    <div
                      key={index}
                      className={`flex flex-col items-center justify-center gap-2 rounded-lg border p-4 text-center ${subCardClass}`}
                    >
                      {sponsor.logo ? (
                        <img
                          src={getOptimizedImageUrl(sponsor.logo, 280)}
                          alt={sponsor.name || "Sponsor"}
                          width={120}
                          height={48}
                          loading="lazy"
                          className="h-12 w-auto max-w-full object-contain"
                        />
                      ) : null}
                      <p className={`text-xs font-medium ${headingClass}`}>
                        {sponsor.name || "Sponsor"}
                      </p>
                    </div>
                  )
                )}
              </div>
            )}

            {section.type === "venue" && (
              <div className="space-y-2 text-sm">
                {(content as unknown as VenueSectionContent).address && (
                  <p className={`flex items-start gap-2 font-medium ${headingClass}`}>
                    <MapPin
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: primaryColor }}
                    />
                    <span>{(content as unknown as VenueSectionContent).address}</span>
                  </p>
                )}
                {(content as unknown as VenueSectionContent).instructions && (
                  <p className={`whitespace-pre-line text-xs leading-relaxed ${bodyClass}`}>
                    {(content as unknown as VenueSectionContent).instructions}
                  </p>
                )}
              </div>
            )}

            {section.type === "faqs" && (
              <div className="space-y-2.5">
                {((content as unknown as FaqsSectionContent).items ?? []).map(
                  (faq, index) => (
                    <details
                      key={index}
                      className={`group rounded-lg border p-3.5 ${subCardClass}`}
                    >
                      <summary
                        className={`flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium ${headingClass}`}
                      >
                        <span className="flex items-center gap-2">
                          <HelpCircle
                            className="h-4 w-4 shrink-0"
                            style={{ color: primaryColor }}
                          />
                          {faq.q || "Question"}
                        </span>
                        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
                      </summary>
                      <p className={`mt-2 pl-6 text-xs leading-relaxed ${bodyClass}`}>
                        {faq.a || ""}
                      </p>
                    </details>
                  )
                )}
              </div>
            )}

            {section.type === "contact" && (
              <div className={`space-y-2 text-sm ${bodyClass}`}>
                {(content as unknown as ContactSectionContent).email && (
                  <p className="flex items-center gap-2">
                    <Mail className="h-4 w-4" style={{ color: primaryColor }} />
                    <span>{(content as unknown as ContactSectionContent).email}</span>
                  </p>
                )}
                {(content as unknown as ContactSectionContent).phone && (
                  <p className="flex items-center gap-2">
                    <Phone className="h-4 w-4" style={{ color: primaryColor }} />
                    <span>{(content as unknown as ContactSectionContent).phone}</span>
                  </p>
                )}
                {(content as unknown as ContactSectionContent).note && (
                  <p className="whitespace-pre-line pt-1 text-xs">
                    {(content as unknown as ContactSectionContent).note}
                  </p>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
