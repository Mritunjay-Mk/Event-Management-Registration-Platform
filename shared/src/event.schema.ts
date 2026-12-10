import { z } from "zod";

export const EVENT_CATEGORIES = [
  "Conference",
  "Workshop",
  "Hackathon",
  "Webinar",
  "Meetup",
  "Cultural",
  "Sports",
  "Other",
] as const;

export type EventMode = "online" | "offline";
export type EventStatus = "draft" | "published" | "unpublished" | "cancelled";
export type LandingTemplate = "classic" | "modern";
export type LandingSectionType =
  | "about"
  | "schedule"
  | "speakers"
  | "sponsors"
  | "venue"
  | "faqs"
  | "contact";
export type FormFieldType =
  | "text"
  | "textarea"
  | "email"
  | "phone"
  | "number"
  | "dropdown"
  | "radio"
  | "checkbox"
  | "date";

export interface LandingSectionDto {
  id: string;
  type: LandingSectionType;
  title: string;
  visible: boolean;
  order: number;
  content: unknown;
}

export interface FormFieldDto {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options: string[];
  placeholder: string;
  order: number;
  validation?: {
    min?: number;
    max?: number;
    minLength?: number;
    maxLength?: number;
  };
}

export interface EventOrganizerDto {
  name: string;
  email: string;
  phone: string;
}

export interface EventLandingPageDto {
  template: LandingTemplate;
  theme: {
    primaryColor: string;
    fontFamily: string;
    bgColor: string;
  };
  heroHeading: string;
  heroSubheading: string;
  highlights: string[];
  sections: LandingSectionDto[];
}

export interface EventDto {
  id: string;
  orgId: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  date: string | null;
  dateFormatted?: string | null;
  startTime: string;
  endTime: string;
  mode: EventMode;
  venue: string;
  onlineLink: string;
  organizer: EventOrganizerDto;
  contactInfo: string;
  bannerUrl: string;
  logoUrl: string;
  status: EventStatus;
  registrationsClosed: boolean;
  registrationStart: string | null;
  registrationEnd: string | null;
  maxRegistrations: number | null;
  landingPage: EventLandingPageDto;
  formFields: FormFieldDto[];
  createdAt: string;
  updatedAt: string;
}

export interface EventListItemDto {
  id: string;
  name: string;
  slug: string;
  category: string;
  date: string | null;
  startTime: string;
  endTime: string;
  mode: EventMode;
  venue: string;
  bannerUrl: string;
  logoUrl: string;
  status: EventStatus;
  registrationsClosed: boolean;
  registrationsCount: number;
  createdAt: string;
}

export const organizerDetailsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organizer name must be at least 2 characters")
    .max(100),
  email: z.string().trim().email("Enter a valid organizer email").toLowerCase(),
  phone: z
    .string()
    .trim()
    .min(7, "Organizer phone must be at least 7 characters")
    .max(20)
    .regex(/^[+\d\s()-]+$/, "Enter a valid organizer phone number"),
});

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export const eventBasicDetailsBaseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Event name must be at least 3 characters")
    .max(120, "Event name is too long"),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters")
    .max(5000, "Description is too long"),
  category: z
    .string()
    .trim()
    .min(2, "Select or enter an event category")
    .max(60),
  template: z.enum(["classic", "modern"]).optional().default("modern"),
  date: z
    .string()
    .trim()
    .min(1, "Event date is required")
    .refine((val) => {
      const dayMonthYear = /^(\d{1,2})[\s./-](\d{1,2})[\s./-](\d{4})$/.exec(val)
        ?? /^(\d{2})(\d{2})(\d{4})$/.exec(val);
      if (!dayMonthYear) return !Number.isNaN(Date.parse(val));
      const day = Number(dayMonthYear[1]);
      const month = Number(dayMonthYear[2]);
      const year = Number(dayMonthYear[3]);
      const parsedDate = new Date(Date.UTC(year, month - 1, day));
      return parsedDate.getUTCFullYear() === year && parsedDate.getUTCMonth() === month - 1 && parsedDate.getUTCDate() === day;
    }, "Enter a valid event date (DD-MM-YYYY)"),
  startTime: z
    .string()
    .trim()
    .regex(timePattern, "Enter a valid start time (HH:MM)"),
  endTime: z
    .string()
    .trim()
    .regex(timePattern, "Enter a valid end time (HH:MM)"),
  mode: z.enum(["online", "offline"]),
  venue: z.string().trim().max(300).optional().default(""),
  onlineLink: z.string().trim().max(500).optional().default(""),
  organizer: organizerDetailsSchema,
  contactInfo: z.string().trim().max(500).optional().default(""),
});

export const eventBasicDetailsSchema = eventBasicDetailsBaseSchema.superRefine(
  (data, ctx) => {
    if (data.mode === "offline" && data.venue.trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["venue"],
        message: "Venue is required for offline events",
      });
    }
    if (data.onlineLink.trim()) {
      const urlCheck = z.string().url().safeParse(data.onlineLink.trim());
      if (!urlCheck.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["onlineLink"],
          message: "Enter a valid URL (e.g. https://meet.google.com/...)",
        });
      }
    }
    if (data.startTime && data.endTime && data.endTime <= data.startTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "End time must be after start time",
      });
    }
  }
);

export const updateEventSchema = eventBasicDetailsBaseSchema
  .partial()
  .extend({
    bannerUrl: z.string().trim().optional(),
    logoUrl: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "offline" && data.venue !== undefined && data.venue.trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["venue"],
        message: "Venue is required for offline events",
      });
    }
    if (data.onlineLink && data.onlineLink.trim()) {
      const urlCheck = z.string().url().safeParse(data.onlineLink.trim());
      if (!urlCheck.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["onlineLink"],
          message: "Enter a valid URL",
        });
      }
    }
    if (data.startTime && data.endTime && data.endTime <= data.startTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "End time must be after start time",
      });
    }
  });

export type EventBasicDetailsInput = z.infer<typeof eventBasicDetailsSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;

export const EVENT_STATUS_ACTIONS = [
  "publish",
  "unpublish",
  "cancel",
  "close_registrations",
  "reopen_registrations",
] as const;

export type EventStatusAction = (typeof EVENT_STATUS_ACTIONS)[number];

export const eventStatusActionSchema = z.object({
  action: z.enum(EVENT_STATUS_ACTIONS),
});

export type EventStatusActionInput = z.infer<typeof eventStatusActionSchema>;

export const eventsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(9),
  status: z
    .enum(["all", "draft", "published", "unpublished", "cancelled"])
    .optional()
    .default("all"),
  search: z.string().trim().max(100).optional().default(""),
});

export type EventsQuery = z.infer<typeof eventsQuerySchema>;

export interface EventsListResponse {
  events: EventListItemDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

