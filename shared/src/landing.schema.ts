import { z } from "zod";
import type { LandingSectionType } from "./event.schema.js";

export const LANDING_TEMPLATES = ["classic", "modern"] as const;

export const LANDING_SECTION_TYPES = [
  "about",
  "schedule",
  "speakers",
  "sponsors",
  "venue",
  "faqs",
  "contact",
] as const;

export const LANDING_FONT_FAMILIES = [
  "Inter",
  "Plus Jakarta Sans",
  "Space Grotesk",
  "Playfair Display",
] as const;

export const LANDING_FONT_CSS_MAP: Record<
  (typeof LANDING_FONT_FAMILIES)[number],
  string
> = {
  Inter: '"Inter", system-ui, sans-serif',
  "Plus Jakarta Sans": '"Plus Jakarta Sans", system-ui, sans-serif',
  "Space Grotesk": '"Space Grotesk", system-ui, sans-serif',
  "Playfair Display": '"Playfair Display", Georgia, serif',
};

export interface ScheduleItem {
  time: string;
  title: string;
  desc: string;
}

export interface SpeakerItem {
  name: string;
  role: string;
  photo: string;
}

export interface SponsorItem {
  name: string;
  logo: string;
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface AboutSectionContent {
  body: string;
}

export interface ScheduleSectionContent {
  items: ScheduleItem[];
}

export interface SpeakersSectionContent {
  items: SpeakerItem[];
}

export interface SponsorsSectionContent {
  items: SponsorItem[];
}

export interface VenueSectionContent {
  address: string;
  instructions: string;
}

export interface FaqsSectionContent {
  items: FaqItem[];
}

export interface ContactSectionContent {
  email: string;
  phone: string;
  note: string;
}

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#([0-9a-fA-F]{6})$/, "Enter a valid 6-digit hex color (e.g. #4f46e5)");

export const landingSectionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  type: z.enum(LANDING_SECTION_TYPES),
  title: z.string().trim().min(1, "Section title is required").max(100),
  visible: z.boolean(),
  order: z.number().int().min(0),
  content: z.unknown(),
});

export const landingPageConfigSchema = z.object({
  template: z.enum(LANDING_TEMPLATES),
  theme: z.object({
    primaryColor: hexColorSchema,
    fontFamily: z.enum(LANDING_FONT_FAMILIES),
    bgColor: hexColorSchema,
  }),
  heroHeading: z
    .string()
    .trim()
    .min(2, "Hero heading must be at least 2 characters")
    .max(160),
  heroSubheading: z.string().trim().max(240).optional().default(""),
  highlights: z
    .array(z.string().trim().min(1).max(120))
    .max(10)
    .optional()
    .default([]),
  sections: z.array(landingSectionSchema).max(20),
});

export const updateLandingPageSchema = z.object({
  landingPage: landingPageConfigSchema,
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters")
    .max(5000)
    .optional(),
});

export type UpdateLandingPageInput = z.infer<typeof updateLandingPageSchema>;

export function createDefaultSectionContent(
  type: LandingSectionType
): Record<string, unknown> {
  switch (type) {
    case "about":
      return { body: "" };
    case "schedule":
      return { items: [{ time: "10:00 AM", title: "Opening Keynote", desc: "" }] };
    case "speakers":
      return { items: [{ name: "", role: "", photo: "" }] };
    case "sponsors":
      return { items: [{ name: "", logo: "" }] };
    case "venue":
      return { address: "", instructions: "" };
    case "faqs":
      return { items: [{ q: "", a: "" }] };
    case "contact":
      return { email: "", phone: "", note: "" };
  }
}

export const LANDING_SECTION_LABELS: Record<LandingSectionType, string> = {
  about: "About",
  schedule: "Schedule",
  speakers: "Speakers / Guests",
  sponsors: "Sponsors",
  venue: "Venue",
  faqs: "FAQs",
  contact: "Contact",
};
