import { z } from "zod";
import type { EventMode, EventStatus } from "./event.schema.js";
import type { OrganizationRole } from "./auth.schema.js";

const PHONE_REGEX = /^[+\d\s()-]{7,20}$/;

export const adminOrganizationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional().default(""),
  status: z.enum(["all", "active", "inactive"]).optional().default("all"),
  role: z.enum(["all", "org", "admin"]).optional().default("all"),
});

export type AdminOrganizationsQuery = z.infer<
  typeof adminOrganizationsQuerySchema
>;

export const adminCreateOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(100, "Organization name is too long"),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters")
    .max(20, "Phone number is too long")
    .regex(PHONE_REGEX, "Enter a valid phone number"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password is too long"),
  description: z
    .string()
    .trim()
    .max(500, "Description must be 500 characters or less")
    .optional()
    .default(""),
  role: z.literal("org").optional().default("org"),
  isActive: z.boolean().optional().default(true),
});

export type AdminCreateOrganizationInput = z.infer<
  typeof adminCreateOrganizationSchema
>;

export const adminUpdateOrganizationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Organization name must be at least 2 characters")
      .max(100, "Organization name is too long")
      .optional(),
    phone: z
      .string()
      .trim()
      .min(7, "Phone number must be at least 7 characters")
      .max(20, "Phone number is too long")
      .regex(PHONE_REGEX, "Enter a valid phone number")
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, "Description must be 500 characters or less")
      .optional(),
    isActive: z.boolean().optional(),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(100, "Password is too long")
      .optional()
      .or(z.literal(""))
      .transform((val) => (val === "" ? undefined : val)),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "Provide at least one field to update",
  });

export type AdminUpdateOrganizationInput = z.infer<
  typeof adminUpdateOrganizationSchema
>;

export const adminEventsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional().default(""),
  status: z
    .enum(["all", "draft", "published", "unpublished", "cancelled"])
    .optional()
    .default("all"),
  orgId: z.string().trim().optional().default(""),
});

export type AdminEventsQuery = z.infer<typeof adminEventsQuerySchema>;

export const adminRegistrationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional().default(""),
  orgId: z.string().trim().optional().default(""),
  eventId: z.string().trim().optional().default(""),
});

export type AdminRegistrationsQuery = z.infer<
  typeof adminRegistrationsQuerySchema
>;

export const adminToggleOrgStatusSchema = z.object({
  isActive: z.boolean(),
});

export type AdminToggleOrgStatusInput = z.infer<
  typeof adminToggleOrgStatusSchema
>;

export const adminUpdateEventStatusSchema = z.object({
  status: z.enum(["draft", "published", "unpublished", "cancelled"]),
  registrationsClosed: z.boolean().optional(),
});

export type AdminUpdateEventStatusInput = z.infer<
  typeof adminUpdateEventStatusSchema
>;

export interface AdminOverviewResponse {
  totalOrganizations: number;
  activeOrganizations: number;
  inactiveOrganizations: number;
  totalEvents: number;
  publishedEvents: number;
  draftEvents: number;
  totalRegistrations: number;
  totalAttendees: number;
  totalContacts: number;
}

export interface AdminOrganizationItemDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  logoUrl: string;
  description: string;
  role: OrganizationRole;
  isActive: boolean;
  isEmailVerified: boolean;
  eventsCount: number;
  publishedEventsCount: number;
  registrationsCount: number;
  contactsCount: number;
  createdAt: string;
}

export interface AdminOrganizationsResponse {
  organizations: AdminOrganizationItemDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminEventItemDto {
  id: string;
  name: string;
  slug: string;
  orgId: string;
  orgName: string;
  orgEmail?: string;
  category: string;
  mode: EventMode;
  venue: string;
  date: string | null;
  status: EventStatus;
  registrationsClosed: boolean;
  registrationsCount: number;
  createdAt: string;
}

export interface AdminOrganizationDetailResponse {
  organization: AdminOrganizationItemDto;
  events: AdminEventItemDto[];
}

export interface AdminEventsResponse {
  events: AdminEventItemDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminRegistrationItemDto {
  id: string;
  registrationId: string;
  name: string;
  email: string;
  phone: string;
  quantity: number;
  ticketCategoryName: string;
  eventId: string;
  eventName: string;
  eventSlug: string;
  orgId: string;
  orgName: string;
  createdAt: string;
}

export interface AdminRegistrationsResponse {
  registrations: AdminRegistrationItemDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
