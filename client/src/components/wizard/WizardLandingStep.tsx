import { lazy, Suspense, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  LANDING_FONT_FAMILIES,
  LANDING_SECTION_LABELS,
  LANDING_SECTION_TYPES,
  updateLandingPageSchema,
  type EventDto,
} from "@ems/shared";
import { SectionContentEditor } from "@/components/builder/SectionContentEditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useUpdateLandingPage } from "@/hooks/useEvents";
import { useLandingBuilderStore } from "@/stores/landingBuilderStore";

const LazyColorPicker = lazy(
  () => import("@/components/builder/LazyColorPicker")
);

interface WizardLandingStepProps {
  event: EventDto;
  onBack: () => void;
  onNext: () => void;
}

const PRIMARY_SWATCHES = ["#4f46e5", "#0284c7", "#059669", "#dc2626", "#d97706", "#0f172a"];
const BG_SWATCHES = ["#ffffff", "#f8fafc", "#f1f5f9", "#0f172a", "#111827"];

export function WizardLandingStep({
  event,
  onBack,
  onNext,
}: WizardLandingStepProps) {
  const [highlightInput, setHighlightInput] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const {
    draft,
    past,
    future,
    selectedSectionId,
    isDirty,
    initDraft,
    selectSection,
    setTemplate,
    setTheme,
    setHero,
    setDescription,
    setHighlights,
    addSection,
    removeSection,
    moveSection,
    toggleSectionVisibility,
    updateSectionTitle,
    updateSectionContent,
    undo,
    redo,
    markSaved,
  } = useLandingBuilderStore();

  const saveMutation = useUpdateLandingPage(event.id);

  useEffect(() => {
    initDraft(event);
  }, [event, initDraft]);

  if (!draft) {
    return <Skeleton className="h-96 w-full rounded-xl" />;
  }

  const { landingPage, description } = draft;
  const selectedSection =
    landingPage.sections.find((s) => s.id === selectedSectionId) ?? null;

  const handleAddHighlight = () => {
    const trimmed = highlightInput.trim();
    if (!trimmed) return;
    if (landingPage.highlights.length >= 10) return;
    setHighlights([...landingPage.highlights, trimmed]);
    setHighlightInput("");
  };

  const handleSave = async (): Promise<boolean> => {
    setValidationError(null);
    const parsed = updateLandingPageSchema.safeParse({
      landingPage,
      description,
    });
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message || "Fix landing page validation errors"
      );
      return false;
    }

    try {
      const updated = await saveMutation.mutateAsync(parsed.data);
      markSaved(updated);
      return true;
    } catch {
      return false;
    }
  };

  const handleSaveAndContinue = async () => {
    if (isDirty) {
      const ok = await handleSave();
      if (!ok) return;
    }
    onNext();
  };

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg">
              Step 5 · No-Code Landing Page Builder
            </CardTitle>
            <CardDescription>
              Choose a template, customize colors and Google Fonts, edit hero copy,
              and arrange page sections.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={past.length === 0}
              onClick={undo}
              title="Undo"
              aria-label="Undo change"
            >
              <Undo2 className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={future.length === 0}
              onClick={redo}
              title="Redo"
              aria-label="Redo change"
            >
              <Redo2 className="h-4 w-4" />
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to={`/dashboard/events/${event.id}/preview`}>
                <ExternalLink className="h-4 w-4" />
                Live Preview
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saveMutation.isPending || !isDirty}
              onClick={() => void handleSave()}
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isDirty ? "Save Page" : "Saved"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-8">
          {validationError && (
            <div className="rounded-lg border border-destructive/40 bg-red-50 px-4 py-2.5 text-xs font-medium text-destructive">
              {validationError}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-xl border bg-slate-50/70 p-4">
              <h3 className="text-sm font-semibold text-slate-900">
                1. Template &amp; Theme
              </h3>

              <div className="space-y-1.5">
                <Label>Template Style</Label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(["classic", "modern"] as const).map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => setTemplate(tpl)}
                      className={`rounded-lg border p-3 text-left transition-colors ${
                        landingPage.template === tpl
                          ? "border-primary bg-accent/60"
                          : "bg-white hover:bg-slate-50"
                      }`}
                    >
                      <p className="text-sm font-semibold capitalize text-slate-900">
                        {tpl}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {tpl === "classic"
                          ? "Clean editorial header + sticky sidebar"
                          : "Dark interactive hero + modern card grid"}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="landing-font">Font Family</Label>
                <select
                  id="landing-font"
                  value={landingPage.theme.fontFamily}
                  onChange={(e) => setTheme({ fontFamily: e.target.value })}
                  className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-sm"
                >
                  {LANDING_FONT_FAMILIES.map((font) => (
                    <option key={font} value={font}>
                      {font}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Suspense fallback={<Skeleton className="h-20 w-full" />}>
                  <LazyColorPicker
                    id="primary-color"
                    label="Primary Color"
                    value={landingPage.theme.primaryColor}
                    swatches={PRIMARY_SWATCHES}
                    onChange={(hex) => setTheme({ primaryColor: hex })}
                  />
                </Suspense>

                <Suspense fallback={<Skeleton className="h-20 w-full" />}>
                  <LazyColorPicker
                    id="bg-color"
                    label="Background Color"
                    value={landingPage.theme.bgColor}
                    swatches={BG_SWATCHES}
                    onChange={(hex) => setTheme({ bgColor: hex })}
                  />
                </Suspense>
              </div>
            </div>

            <div className="space-y-4 rounded-xl border bg-slate-50/70 p-4">
              <h3 className="text-sm font-semibold text-slate-900">
                2. Hero Copy &amp; Highlights
              </h3>

              <div className="space-y-1.5">
                <Label htmlFor="hero-heading">Hero Heading</Label>
                <Input
                  id="hero-heading"
                  value={landingPage.heroHeading}
                  onChange={(e) => setHero({ heroHeading: e.target.value })}
                  placeholder={event.name}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="hero-subheading">Hero Subheading</Label>
                <Input
                  id="hero-subheading"
                  value={landingPage.heroSubheading}
                  onChange={(e) => setHero({ heroSubheading: e.target.value })}
                  placeholder="A one-line tagline for your attendees"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="landing-desc">Event Overview Description</Label>
                <Textarea
                  id="landing-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Key Highlights ({landingPage.highlights.length}/10)</Label>
                <div className="flex gap-2">
                  <Input
                    value={highlightInput}
                    onChange={(e) => setHighlightInput(e.target.value)}
                    placeholder="e.g. Free Lunch, Live Demos, Certificate"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddHighlight();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleAddHighlight}
                  >
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>

                {landingPage.highlights.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {landingPage.highlights.map((item, idx) => (
                      <Badge
                        key={idx}
                        variant="secondary"
                        className="gap-1.5 pr-1.5 font-normal"
                      >
                        {item}
                        <button
                          type="button"
                          onClick={() =>
                            setHighlights(
                              landingPage.highlights.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label={`Remove ${item}`}
                          className="rounded hover:text-destructive"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                3. Page Sections
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {LANDING_SECTION_TYPES.map((type) => (
                  <Button
                    key={type}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => addSection(type)}
                    className="h-7 px-2.5 text-xs"
                  >
                    <Plus className="h-3 w-3" />
                    {LANDING_SECTION_LABELS[type]}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <ul className="space-y-2 lg:col-span-5">
                {landingPage.sections.map((section, index) => {
                  const isSelected = section.id === selectedSectionId;

                  return (
                    <li
                      key={section.id}
                      onClick={() => selectSection(section.id)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-3 transition-colors ${
                        isSelected
                          ? "border-primary bg-accent/40"
                          : "bg-white hover:bg-slate-50"
                      } ${!section.visible ? "opacity-60" : ""}`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {section.title}
                        </p>
                        <p className="text-[11px] uppercase tracking-wide text-slate-500">
                          {LANDING_SECTION_LABELS[section.type]}
                        </p>
                      </div>

                      <div
                        className="flex shrink-0 items-center gap-0.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={index === 0}
                          onClick={() => moveSection(section.id, "up")}
                          aria-label={`Move ${section.title} up`}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={index === landingPage.sections.length - 1}
                          onClick={() => moveSection(section.id, "down")}
                          aria-label={`Move ${section.title} down`}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => toggleSectionVisibility(section.id)}
                          aria-label={
                            section.visible ? "Hide section" : "Show section"
                          }
                        >
                          {section.visible ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          onClick={() => removeSection(section.id)}
                          aria-label={`Delete ${section.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="rounded-xl border bg-white p-4 shadow-sm lg:col-span-7">
                {selectedSection ? (
                  <SectionContentEditor
                    eventId={event.id}
                    section={selectedSection}
                    onChangeTitle={(title) =>
                      updateSectionTitle(selectedSection.id, title)
                    }
                    onChangeContent={(content) =>
                      updateSectionContent(selectedSection.id, content)
                    }
                  />
                ) : (
                  <p className="py-10 text-center text-sm text-slate-500">
                    Add or select a section on the left to edit its content.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-6">
            <Button type="button" variant="outline" onClick={onBack}>
              Back to Form
            </Button>
            <Button
              type="button"
              onClick={() => void handleSaveAndContinue()}
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {isDirty ? "Save & Continue" : "Continue to Review"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
