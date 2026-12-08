import { useState, type ChangeEvent } from "react";
import { Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "react-toastify";
import {
  getOptimizedImageUrl,
  type AboutSectionContent,
  type ContactSectionContent,
  type FaqsSectionContent,
  type LandingSectionDto,
  type ScheduleSectionContent,
  type SpeakersSectionContent,
  type SponsorsSectionContent,
  type VenueSectionContent,
} from "@ems/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUploadSectionImage } from "@/hooks/useEvents";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE = 2 * 1024 * 1024;

interface SectionContentEditorProps {
  eventId: string;
  section: LandingSectionDto;
  onChangeTitle: (title: string) => void;
  onChangeContent: (content: unknown) => void;
}

export function SectionContentEditor({
  eventId,
  section,
  onChangeTitle,
  onChangeContent,
}: SectionContentEditorProps) {
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const uploadImageMutation = useUploadSectionImage(eventId);
  const content = (section.content ?? {}) as Record<string, unknown>;

  const handleImageUpload = async (
    index: number,
    onUrlReady: (url: string) => void,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.error("Only JPG, PNG, and WebP images are allowed.");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      toast.error("Image must be 2MB or smaller.");
      return;
    }

    setUploadingIndex(index);
    try {
      const url = await uploadImageMutation.mutateAsync(file);
      onUrlReady(url);
    } catch {
      // Error toast handled in hook
    } finally {
      setUploadingIndex(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="section-title">Section Heading</Label>
        <Input
          id="section-title"
          value={section.title}
          onChange={(e) => onChangeTitle(e.target.value)}
        />
      </div>

      {section.type === "about" && (
        <div className="space-y-1.5">
          <Label htmlFor="about-body">Section Content</Label>
          <Textarea
            id="about-body"
            rows={5}
            value={(content as unknown as AboutSectionContent).body ?? ""}
            onChange={(e) => onChangeContent({ body: e.target.value })}
            placeholder="Share full details, audience, and takeaways..."
          />
        </div>
      )}

      {section.type === "schedule" && (() => {
        const items = (content as unknown as ScheduleSectionContent).items ?? [];
        const updateItem = (
          index: number,
          patch: Partial<{ time: string; title: string; desc: string }>
        ) => {
          const next = items.map((item, i) =>
            i === index ? { ...item, ...patch } : item
          );
          onChangeContent({ items: next });
        };

        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Schedule Sessions</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  onChangeContent({
                    items: [...items, { time: "", title: "", desc: "" }],
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Session
              </Button>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="space-y-2 rounded-lg border bg-slate-50/70 p-3">
                <div className="grid gap-2 sm:grid-cols-3">
                  <Input
                    value={item.time}
                    placeholder="10:00 AM"
                    onChange={(e) => updateItem(idx, { time: e.target.value })}
                  />
                  <Input
                    className="sm:col-span-2"
                    value={item.title}
                    placeholder="Session Title"
                    onChange={(e) => updateItem(idx, { title: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={item.desc}
                    placeholder="Brief description (optional)"
                    onChange={(e) => updateItem(idx, { desc: e.target.value })}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      onChangeContent({
                        items: items.filter((_, i) => i !== idx),
                      })
                    }
                    aria-label="Remove session"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      {section.type === "speakers" && (() => {
        const items = (content as unknown as SpeakersSectionContent).items ?? [];
        const updateSpeaker = (
          index: number,
          patch: Partial<{ name: string; role: string; photo: string }>
        ) => {
          const next = items.map((item, i) =>
            i === index ? { ...item, ...patch } : item
          );
          onChangeContent({ items: next });
        };

        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Speakers / Guests</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  onChangeContent({
                    items: [...items, { name: "", role: "", photo: "" }],
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Speaker
              </Button>
            </div>
            {items.map((speaker, idx) => (
              <div key={idx} className="space-y-2.5 rounded-lg border bg-slate-50/70 p-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    value={speaker.name}
                    placeholder="Speaker Name"
                    onChange={(e) => updateSpeaker(idx, { name: e.target.value })}
                  />
                  <Input
                    value={speaker.role}
                    placeholder="Role / Company"
                    onChange={(e) => updateSpeaker(idx, { role: e.target.value })}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {speaker.photo && (
                      <img
                        src={getOptimizedImageUrl(speaker.photo, 96)}
                        alt={speaker.name || "Speaker"}
                        width={36}
                        height={36}
                        loading="lazy"
                        className="h-9 w-9 rounded-full border object-cover"
                      />
                    )}
                    <Label
                      htmlFor={`speaker-photo-${section.id}-${idx}`}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {uploadingIndex === idx ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {speaker.photo ? "Change Photo" : "Upload Photo"}
                    </Label>
                    <input
                      id={`speaker-photo-${section.id}-${idx}`}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) =>
                        void handleImageUpload(
                          idx,
                          (url) => updateSpeaker(idx, { photo: url }),
                          e
                        )
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      onChangeContent({
                        items: items.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      {section.type === "sponsors" && (() => {
        const items = (content as unknown as SponsorsSectionContent).items ?? [];
        const updateSponsor = (
          index: number,
          patch: Partial<{ name: string; logo: string }>
        ) => {
          const next = items.map((item, i) =>
            i === index ? { ...item, ...patch } : item
          );
          onChangeContent({ items: next });
        };

        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Sponsors</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  onChangeContent({
                    items: [...items, { name: "", logo: "" }],
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Sponsor
              </Button>
            </div>
            {items.map((sponsor, idx) => (
              <div key={idx} className="space-y-2 rounded-lg border bg-slate-50/70 p-3">
                <Input
                  value={sponsor.name}
                  placeholder="Sponsor Name"
                  onChange={(e) => updateSponsor(idx, { name: e.target.value })}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {sponsor.logo && (
                      <img
                        src={getOptimizedImageUrl(sponsor.logo, 140)}
                        alt={sponsor.name || "Sponsor"}
                        width={60}
                        height={32}
                        loading="lazy"
                        className="h-8 w-auto rounded border bg-white object-contain p-0.5"
                      />
                    )}
                    <Label
                      htmlFor={`sponsor-logo-${section.id}-${idx}`}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {uploadingIndex === idx ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {sponsor.logo ? "Change Logo" : "Upload Logo"}
                    </Label>
                    <input
                      id={`sponsor-logo-${section.id}-${idx}`}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) =>
                        void handleImageUpload(
                          idx,
                          (url) => updateSponsor(idx, { logo: url }),
                          e
                        )
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      onChangeContent({
                        items: items.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      {section.type === "venue" && (() => {
        const venue = content as unknown as VenueSectionContent;
        return (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="venue-address">Address / Platform</Label>
              <Input
                id="venue-address"
                value={venue.address ?? ""}
                onChange={(e) =>
                  onChangeContent({ ...venue, address: e.target.value })
                }
                placeholder="Hall address or Zoom/Meet instructions"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="venue-instructions">Directions / Notes</Label>
              <Textarea
                id="venue-instructions"
                rows={3}
                value={venue.instructions ?? ""}
                onChange={(e) =>
                  onChangeContent({ ...venue, instructions: e.target.value })
                }
                placeholder="Parking, gate entry, or check-in instructions..."
              />
            </div>
          </div>
        );
      })()}

      {section.type === "faqs" && (() => {
        const items = (content as unknown as FaqsSectionContent).items ?? [];
        const updateFaq = (
          index: number,
          patch: Partial<{ q: string; a: string }>
        ) => {
          const next = items.map((item, i) =>
            i === index ? { ...item, ...patch } : item
          );
          onChangeContent({ items: next });
        };

        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Frequently Asked Questions</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  onChangeContent({ items: [...items, { q: "", a: "" }] })
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add FAQ
              </Button>
            </div>
            {items.map((faq, idx) => (
              <div key={idx} className="space-y-2 rounded-lg border bg-slate-50/70 p-3">
                <Input
                  value={faq.q}
                  placeholder="Question"
                  onChange={(e) => updateFaq(idx, { q: e.target.value })}
                />
                <div className="flex items-start gap-2">
                  <Textarea
                    rows={2}
                    value={faq.a}
                    placeholder="Answer"
                    onChange={(e) => updateFaq(idx, { a: e.target.value })}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      onChangeContent({
                        items: items.filter((_, i) => i !== idx),
                      })
                    }
                    aria-label="Remove FAQ"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      {section.type === "contact" && (() => {
        const contact = content as unknown as ContactSectionContent;
        return (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="contact-email">Email</Label>
                <Input
                  id="contact-email"
                  value={contact.email ?? ""}
                  onChange={(e) =>
                    onChangeContent({ ...contact, email: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="contact-phone">Phone</Label>
                <Input
                  id="contact-phone"
                  value={contact.phone ?? ""}
                  onChange={(e) =>
                    onChangeContent({ ...contact, phone: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact-note">Additional Note</Label>
              <Textarea
                id="contact-note"
                rows={2}
                value={contact.note ?? ""}
                onChange={(e) =>
                  onChangeContent({ ...contact, note: e.target.value })
                }
              />
            </div>
          </div>
        );
      })()}
    </div>
  );
}
