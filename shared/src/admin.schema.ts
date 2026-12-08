import { z } from "zod";
import type { EventStatus } from "./event.schema.js";
import type { OrganizationRole } from "./auth.schema.js";

export const adminOrganizationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional().default(""),
  status: z.enum(["all", "active", "inactive"]).optional().default("all"),
});

export type AdminOrganizationsQuery = z.infer<
  typeof adminOrganizationsQuerySchema
>;

export const adminEventsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional().default(""),
  status: z
    .enum(["all", "draft", "published", "unpublished", "cancelled"])
    .optional()
    .default("all"),
});

export type AdminEventsQuery = z.infer<typeof adminEventsQuerySchema>;

export const adminToggleOrgStatusSchema = z.object({
  isActive: z.boolean(),
});

export type AdminToggleOrgStatusInput = z.infer<
  typeof adminToggleOrgStatusSchema
>;

export const adminUpdateEventStatusSchema = z.object({
  status: z.enum(["published", "unpublished", "cancelled"]),
});

export type AdminUpdateEventStatusInput = z.infer<
  typeof adminUpdateEventStatusSchema
>;

export interface AdminOverviewResponse {
  totalOrganizations: number;
  activeOrganizations: number;
  totalEvents: number;
  publishedEvents: number;
  totalRegistrations: number;
  totalContacts: number;
}

export interface AdminOrganizationItemDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  logoUrl: string;
  role: OrganizationRole;
  isActive: boolean;
  eventsCount: number;
  registrationsCount: number;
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
  category: string;
  date: string | null;
  status: EventStatus;
  registrationsClosed: boolean;
  registrationsCount: number;
  createdAt: string;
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
