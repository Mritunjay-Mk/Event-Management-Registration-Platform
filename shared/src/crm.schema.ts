import { z } from "zod";

export const CONTACT_STATUSES = [
  "lead",
  "registered",
  "attended",
  "vip",
  "inactive",
] as const;

export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const contactsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional().default(""),
  status: z.enum(["all", ...CONTACT_STATUSES]).optional().default("all"),
  tag: z.string().trim().max(40).optional().default(""),
});

export type ContactsQuery = z.infer<typeof contactsQuerySchema>;

const contactTagSchema = z.string().trim().min(1).max(30);

export const createContactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Contact name must be at least 2 characters")
    .max(100, "Contact name is too long"),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  phone: z
    .string()
    .trim()
    .max(20, "Phone number is too long")
    .refine(
      (val) => val === "" || /^[+\d\s()-]{7,20}$/.test(val),
      "Enter a valid phone number"
    )
    .optional()
    .default(""),
  status: z.enum(CONTACT_STATUSES).optional().default("lead"),
  tags: z.array(contactTagSchema).max(20).optional().default([]),
  emailMarketingConsent: z.boolean().optional().default(false),
});

export type CreateContactInput = z.infer<typeof createContactSchema>;

export const updateContactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Contact name must be at least 2 characters")
    .max(100, "Contact name is too long")
    .optional(),
  phone: z
    .string()
    .trim()
    .max(20, "Phone number is too long")
    .refine(
      (val) => val === "" || /^[+\d\s()-]{7,20}$/.test(val),
      "Enter a valid phone number"
    )
    .optional(),
  status: z.enum(CONTACT_STATUSES).optional(),
  tags: z.array(contactTagSchema).max(20).optional(),
  emailMarketingConsent: z.boolean().optional(),
});

export type UpdateContactInput = z.infer<typeof updateContactSchema>;

export const addContactNoteSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Note cannot be empty")
    .max(1000, "Note must be 1000 characters or less"),
});

export type AddContactNoteInput = z.infer<typeof addContactNoteSchema>;

export interface ContactNoteDto {
  id: string;
  text: string;
  createdAt: string;
}

export interface ContactDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: ContactStatus;
  emailMarketingConsent: boolean;
  emailMarketingConsentAt: string | null;
  tags: string[];
  notes: ContactNoteDto[];
  eventsCount: number;
  lastRegisteredAt: string | null;
  firstSourceEventId: string | null;
  firstSourceEventName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContactEventHistoryItemDto {
  id: string;
  registrationId: string;
  eventId: string;
  eventName: string;
  eventSlug: string;
  eventDate: string | null;
  ticketCategoryName: string;
  createdAt: string;
}

export interface CrmContactsStatsDto {
  totalContacts: number;
  leadCount: number;
  registeredCount: number;
  attendedCount: number;
  vipCount: number;
}

export interface ContactsListResponse {
  contacts: ContactDto[];
  stats: CrmContactsStatsDto;
  availableTags: string[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ContactDetailResponse {
  contact: ContactDto;
  registrations: ContactEventHistoryItemDto[];
}
