import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import type {
  AdminCreateOrganizationInput,
  AdminEventItemDto,
  AdminEventsQuery,
  AdminEventsResponse,
  AdminOrganizationDetailResponse,
  AdminOrganizationItemDto,
  AdminOrganizationsQuery,
  AdminOrganizationsResponse,
  AdminOverviewResponse,
  AdminRegistrationItemDto,
  AdminRegistrationsQuery,
  AdminRegistrationsResponse,
  AdminUpdateEventStatusInput,
  AdminUpdateOrganizationInput,
} from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { ChatbotKnowledge } from "../models/ChatbotKnowledge.js";
import { Contact } from "../models/Contact.js";
import { EmailCampaign } from "../models/EmailCampaign.js";
import { EmailOtp } from "../models/EmailOtp.js";
import { Event } from "../models/Event.js";
import { Organization, type IOrganization } from "../models/Organization.js";
import { PaymentAttempt } from "../models/PaymentAttempt.js";
import { Registration } from "../models/Registration.js";
import { TicketCategory } from "../models/TicketCategory.js";
import { escapeRegex } from "../utils/regex.js";

export function assertAdminActor(actorOrg?: IOrganization): IOrganization {
  if (!actorOrg) {
    throw new AppError("Authentication required", 401);
  }
  if (!actorOrg.isActive) {
    throw new AppError("Your organization account has been deactivated", 403);
  }
  if (actorOrg.role !== "admin") {
    throw new AppError("Admin access required", 403);
  }
  return actorOrg;
}

async function ensureAnotherActiveAdminExists(excludeOrgId: mongoose.Types.ObjectId): Promise<void> {
  const otherAdmins = await Organization.countDocuments({
    _id: { $ne: excludeOrgId },
    role: "admin",
    isActive: true,
  });
  if (otherAdmins === 0) {
    throw new AppError(
      "Cannot deactivate, demote, or delete the last active admin account",
      400
    );
  }
}

async function computeOrganizationStats(orgIds: mongoose.Types.ObjectId[]) {
  const eventsCountByOrg = new Map<string, number>();
  const publishedEventsByOrg = new Map<string, number>();
  const regsCountByOrg = new Map<string, number>();
  const contactsCountByOrg = new Map<string, number>();

  if (orgIds.length === 0) {
    return {
      eventsCountByOrg,
      publishedEventsByOrg,
      regsCountByOrg,
      contactsCountByOrg,
    };
  }

  const [orgEvents, contactCounts] = await Promise.all([
    Event.find({ orgId: { $in: orgIds } })
      .select("_id orgId status")
      .lean(),
    Contact.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $match: { orgId: { $in: orgIds } } },
      { $group: { _id: "$orgId", count: { $sum: 1 } } },
    ]),
  ]);

  for (const row of contactCounts) {
    contactsCountByOrg.set(row._id.toString(), row.count);
  }

  const eventToOrg = new Map<string, string>();
  const eventIds: mongoose.Types.ObjectId[] = [];

  for (const evt of orgEvents) {
    const oid = evt.orgId.toString();
    eventsCountByOrg.set(oid, (eventsCountByOrg.get(oid) ?? 0) + 1);
    if (evt.status === "published") {
      publishedEventsByOrg.set(oid, (publishedEventsByOrg.get(oid) ?? 0) + 1);
    }
    eventToOrg.set(evt._id.toString(), oid);
    eventIds.push(evt._id);
  }

  if (eventIds.length > 0) {
    const regCounts = await Registration.aggregate<{
      _id: mongoose.Types.ObjectId;
      count: number;
    }>([
      { $match: { eventId: { $in: eventIds } } },
      { $group: { _id: "$eventId", count: { $sum: 1 } } },
    ]);

    for (const row of regCounts) {
      const oid = eventToOrg.get(row._id.toString());
      if (oid) {
        regsCountByOrg.set(oid, (regsCountByOrg.get(oid) ?? 0) + row.count);
      }
    }
  }

  return {
    eventsCountByOrg,
    publishedEventsByOrg,
    regsCountByOrg,
    contactsCountByOrg,
  };
}

function serializeAdminOrganization(
  org: {
    _id: mongoose.Types.ObjectId;
    name: string;
    email: string;
    phone: string;
    logoUrl?: string;
    description?: string;
    role: "org" | "admin";
    isActive: boolean;
    isEmailVerified?: boolean;
    createdAt: Date;
  },
  stats: {
    eventsCountByOrg: Map<string, number>;
    publishedEventsByOrg: Map<string, number>;
    regsCountByOrg: Map<string, number>;
    contactsCountByOrg: Map<string, number>;
  }
): AdminOrganizationItemDto {
  const oid = org._id.toString();
  return {
    id: oid,
    name: org.name,
    email: org.email,
    phone: org.phone,
    logoUrl: org.logoUrl ?? "",
    description: org.description ?? "",
    role: org.role,
    isActive: org.isActive,
    isEmailVerified: org.isEmailVerified ?? true,
    eventsCount: stats.eventsCountByOrg.get(oid) ?? 0,
    publishedEventsCount: stats.publishedEventsByOrg.get(oid) ?? 0,
    registrationsCount: stats.regsCountByOrg.get(oid) ?? 0,
    contactsCount: stats.contactsCountByOrg.get(oid) ?? 0,
    createdAt: new Date(org.createdAt).toISOString(),
  };
}

export async function getPlatformOverview(
  actorOrg?: IOrganization
): Promise<AdminOverviewResponse> {
  assertAdminActor(actorOrg);

  const [
    totalOrganizations,
    activeOrganizations,
    totalEvents,
    publishedEvents,
    draftEvents,
    totalRegistrations,
    attendeeAgg,
    totalContacts,
  ] = await Promise.all([
    Organization.countDocuments({}),
    Organization.countDocuments({ isActive: true }),
    Event.countDocuments({}),
    Event.countDocuments({ status: "published" }),
    Event.countDocuments({ status: "draft" }),
    Registration.countDocuments({}),
    Registration.aggregate<{ totalAttendees: number }>([
      { $group: { _id: null, totalAttendees: { $sum: { $ifNull: ["$quantity", 1] } } } },
    ]),
    Contact.countDocuments({}),
  ]);

  return {
    totalOrganizations,
    activeOrganizations,
    inactiveOrganizations: Math.max(0, totalOrganizations - activeOrganizations),
    totalEvents,
    publishedEvents,
    draftEvents,
    totalRegistrations,
    totalAttendees: attendeeAgg[0]?.totalAttendees ?? totalRegistrations,
    totalContacts,
  };
}

export async function listPlatformOrganizations(
  actorOrg: IOrganization | undefined,
  query: AdminOrganizationsQuery
): Promise<AdminOrganizationsResponse> {
  assertAdminActor(actorOrg);

  const filter: Record<string, unknown> = {};
  if (query.status === "active") {
    filter.isActive = true;
  } else if (query.status === "inactive") {
    filter.isActive = false;
  }
  if (query.role && query.role !== "all") {
    filter.role = query.role;
  }
  if (query.search) {
    const escaped = escapeRegex(query.search);
    const pattern = { $regex: escaped, $options: "i" };
    filter.$or = [{ name: pattern }, { email: pattern }, { phone: pattern }];
  }

  const skip = (query.page - 1) * query.limit;

  const [total, orgDocs] = await Promise.all([
    Organization.countDocuments(filter),
    Organization.find(filter)
      .select("-passwordHash")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
  ]);

  const stats = await computeOrganizationStats(orgDocs.map((org) => org._id));
  const organizations = orgDocs.map((org) => serializeAdminOrganization(org, stats));

  return {
    organizations,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getOrganizationDetailsForAdmin(
  actorOrg: IOrganization | undefined,
  organizationId: string
): Promise<AdminOrganizationDetailResponse> {
  assertAdminActor(actorOrg);

  if (!mongoose.isValidObjectId(organizationId)) {
    throw new AppError("Organization not found", 404);
  }

  const org = await Organization.findById(organizationId)
    .select("-passwordHash")
    .lean();
  if (!org) {
    throw new AppError("Organization not found", 404);
  }

  const [stats, eventDocs] = await Promise.all([
    computeOrganizationStats([org._id]),
    Event.find({ orgId: org._id })
      .select("_id name slug orgId category mode venue date status registrationsClosed createdAt")
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const eventIds = eventDocs.map((evt) => evt._id);
  const regCounts =
    eventIds.length > 0
      ? await Registration.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
          { $match: { eventId: { $in: eventIds } } },
          { $group: { _id: "$eventId", count: { $sum: 1 } } },
        ])
      : [];
  const regCountMap = new Map(regCounts.map((row) => [row._id.toString(), row.count]));

  const events: AdminEventItemDto[] = eventDocs.map((evt) => ({
    id: evt._id.toString(),
    name: evt.name,
    slug: evt.slug,
    orgId: org._id.toString(),
    orgName: org.name,
    orgEmail: org.email,
    category: evt.category,
    mode: evt.mode,
    venue: evt.venue,
    date: evt.date ? new Date(evt.date).toISOString() : null,
    status: evt.status,
    registrationsClosed: evt.registrationsClosed,
    registrationsCount: regCountMap.get(evt._id.toString()) ?? 0,
    createdAt: new Date(evt.createdAt).toISOString(),
  }));

  return {
    organization: serializeAdminOrganization(org, stats),
    events,
  };
}

export async function createOrganizationByAdmin(
  actorOrg: IOrganization | undefined,
  input: AdminCreateOrganizationInput
): Promise<AdminOrganizationItemDto> {
  assertAdminActor(actorOrg);

  const existing = await Organization.exists({ email: input.email });
  if (existing) {
    throw new AppError("An organization with this email already exists", 409);
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const org = await Organization.create({
    name: input.name,
    email: input.email,
    phone: input.phone,
    passwordHash,
    description: input.description ?? "",
    logoUrl: "",
    role: "org",
    isActive: input.isActive ?? true,
    isEmailVerified: true,
  });

  const stats = await computeOrganizationStats([]);
  return serializeAdminOrganization(org, stats);
}

export async function updateOrganizationByAdmin(
  actorOrg: IOrganization | undefined,
  organizationId: string,
  updates: AdminUpdateOrganizationInput
): Promise<AdminOrganizationItemDto> {
  const admin = assertAdminActor(actorOrg);

  if (!mongoose.isValidObjectId(organizationId)) {
    throw new AppError("Organization not found", 404);
  }

  const targetOrg = await Organization.findById(organizationId).select("+passwordHash");
  if (!targetOrg) {
    throw new AppError("Organization not found", 404);
  }

  if (targetOrg._id.equals(admin._id) && updates.isActive === false) {
    throw new AppError("You cannot deactivate your own admin account", 400);
  }

  if (targetOrg.role === "admin" && updates.isActive === false) {
    await ensureAnotherActiveAdminExists(targetOrg._id);
  }

  if (updates.name !== undefined) targetOrg.name = updates.name.trim();
  if (updates.phone !== undefined) targetOrg.phone = updates.phone.trim();
  if (updates.description !== undefined) targetOrg.description = updates.description.trim();
  if (updates.isActive !== undefined) targetOrg.isActive = updates.isActive;
  if (updates.newPassword !== undefined) {
    targetOrg.passwordHash = await bcrypt.hash(updates.newPassword, 12);
  }

  await targetOrg.save();
  const stats = await computeOrganizationStats([targetOrg._id]);
  return serializeAdminOrganization(targetOrg, stats);
}

export async function deleteOrganizationByAdmin(
  actorOrg: IOrganization | undefined,
  organizationId: string
): Promise<{ id: string; name: string; email: string; deletedEventsCount: number }> {
  const admin = assertAdminActor(actorOrg);

  if (!mongoose.isValidObjectId(organizationId)) {
    throw new AppError("Organization not found", 404);
  }

  const targetOrg = await Organization.findById(organizationId);
  if (!targetOrg) {
    throw new AppError("Organization not found", 404);
  }

  if (targetOrg._id.equals(admin._id)) {
    throw new AppError("You cannot delete your own admin account", 400);
  }

  if (targetOrg.role === "admin" && targetOrg.isActive) {
    await ensureAnotherActiveAdminExists(targetOrg._id);
  }

  const orgEvents = await Event.find({ orgId: targetOrg._id }).select("_id").lean();
  const eventIds = orgEvents.map((evt) => evt._id);

  await Promise.all([
    eventIds.length > 0 ? TicketCategory.deleteMany({ eventId: { $in: eventIds } }) : Promise.resolve(),
    eventIds.length > 0 ? Registration.deleteMany({ eventId: { $in: eventIds } }) : Promise.resolve(),
    eventIds.length > 0 ? PaymentAttempt.deleteMany({ eventId: { $in: eventIds } }) : Promise.resolve(),
    Event.deleteMany({ orgId: targetOrg._id }),
    Contact.deleteMany({ orgId: targetOrg._id }),
    EmailCampaign.deleteMany({ orgId: targetOrg._id }),
    ChatbotKnowledge.deleteMany({ orgId: targetOrg._id }),
    EmailOtp.deleteMany({ email: targetOrg.email }),
    targetOrg.deleteOne(),
  ]);

  return {
    id: targetOrg._id.toString(),
    name: targetOrg.name,
    email: targetOrg.email,
    deletedEventsCount: eventIds.length,
  };
}

export async function listPlatformEvents(
  actorOrg: IOrganization | undefined,
  query: AdminEventsQuery
): Promise<AdminEventsResponse> {
  assertAdminActor(actorOrg);

  const filter: Record<string, unknown> = {};
  if (query.status && query.status !== "all") {
    filter.status = query.status;
  }
  if (query.orgId) {
    if (!mongoose.isValidObjectId(query.orgId)) {
      throw new AppError("Invalid organization filter", 400);
    }
    filter.orgId = new mongoose.Types.ObjectId(query.orgId);
  }

  if (query.search) {
    const escaped = escapeRegex(query.search);
    const pattern = { $regex: escaped, $options: "i" };
    const matchingOrgs = await Organization.find({
      $or: [{ name: pattern }, { email: pattern }],
    })
      .select("_id")
      .lean();

    const orClauses: Record<string, unknown>[] = [
      { name: pattern },
      { category: pattern },
      { slug: pattern },
      { venue: pattern },
    ];
    if (matchingOrgs.length > 0) {
      orClauses.push({ orgId: { $in: matchingOrgs.map((org) => org._id) } });
    }
    filter.$or = orClauses;
  }

  const skip = (query.page - 1) * query.limit;

  const [total, eventDocs] = await Promise.all([
    Event.countDocuments(filter),
    Event.find(filter)
      .select("_id name slug orgId category mode venue date status registrationsClosed createdAt")
      .populate<{ orgId: { _id: mongoose.Types.ObjectId; name: string; email?: string } | null }>(
        "orgId",
        "name email"
      )
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
  ]);

  const eventIds = eventDocs.map((evt) => evt._id);
  const regCounts =
    eventIds.length > 0
      ? await Registration.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
          { $match: { eventId: { $in: eventIds } } },
          { $group: { _id: "$eventId", count: { $sum: 1 } } },
        ])
      : [];
  const regCountMap = new Map(regCounts.map((row) => [row._id.toString(), row.count]));

  const events: AdminEventItemDto[] = eventDocs.map((evt) => ({
    id: evt._id.toString(),
    name: evt.name,
    slug: evt.slug,
    orgId: evt.orgId?._id?.toString() ?? String(evt.orgId ?? ""),
    orgName: evt.orgId?.name ?? "Organization",
    orgEmail: evt.orgId?.email ?? "",
    category: evt.category,
    mode: evt.mode,
    venue: evt.venue,
    date: evt.date ? new Date(evt.date).toISOString() : null,
    status: evt.status,
    registrationsClosed: evt.registrationsClosed,
    registrationsCount: regCountMap.get(evt._id.toString()) ?? 0,
    createdAt: new Date(evt.createdAt).toISOString(),
  }));

  return {
    events,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function moderateEventByAdmin(
  actorOrg: IOrganization | undefined,
  eventId: string,
  input: AdminUpdateEventStatusInput
): Promise<{ id: string; name: string; status: string; registrationsClosed: boolean }> {
  assertAdminActor(actorOrg);

  if (!mongoose.isValidObjectId(eventId)) {
    throw new AppError("Event not found", 404);
  }

  const event = await Event.findById(eventId);
  if (!event) {
    throw new AppError("Event not found", 404);
  }

  if (input.status === "published") {
    const ticketCount = await TicketCategory.countDocuments({ eventId: event._id });
    if (ticketCount === 0) {
      throw new AppError(
        "Cannot publish an event that has no ticket categories",
        400
      );
    }
  }

  event.status = input.status;
  if (input.registrationsClosed !== undefined) {
    event.registrationsClosed = input.registrationsClosed;
  }
  await event.save();

  return {
    id: event._id.toString(),
    name: event.name,
    status: event.status,
    registrationsClosed: event.registrationsClosed,
  };
}

export async function deleteEventByAdmin(
  actorOrg: IOrganization | undefined,
  eventId: string
): Promise<{ id: string; name: string }> {
  assertAdminActor(actorOrg);

  if (!mongoose.isValidObjectId(eventId)) {
    throw new AppError("Event not found", 404);
  }

  const event = await Event.findById(eventId);
  if (!event) {
    throw new AppError("Event not found", 404);
  }

  await Promise.all([
    TicketCategory.deleteMany({ eventId: event._id }),
    Registration.deleteMany({ eventId: event._id }),
    PaymentAttempt.deleteMany({ eventId: event._id }),
    event.deleteOne(),
  ]);

  return {
    id: event._id.toString(),
    name: event.name,
  };
}

export async function listPlatformRegistrations(
  actorOrg: IOrganization | undefined,
  query: AdminRegistrationsQuery
): Promise<AdminRegistrationsResponse> {
  assertAdminActor(actorOrg);

  const filter: Record<string, unknown> = {};

  if (query.eventId) {
    if (!mongoose.isValidObjectId(query.eventId)) {
      throw new AppError("Invalid event filter", 400);
    }
    filter.eventId = new mongoose.Types.ObjectId(query.eventId);
  } else if (query.orgId) {
    if (!mongoose.isValidObjectId(query.orgId)) {
      throw new AppError("Invalid organization filter", 400);
    }
    const orgEvents = await Event.find({ orgId: query.orgId }).select("_id").lean();
    filter.eventId = { $in: orgEvents.map((e) => e._id) };
  }

  if (query.search) {
    const escaped = escapeRegex(query.search);
    const pattern = { $regex: escaped, $options: "i" };
    const matchingEvents = await Event.find({ name: pattern }).select("_id").lean();
    const orClauses: Record<string, unknown>[] = [
      { name: pattern },
      { email: pattern },
      { phone: pattern },
      { registrationId: pattern },
    ];
    if (matchingEvents.length > 0) {
      orClauses.push({ eventId: { $in: matchingEvents.map((e) => e._id) } });
    }
    filter.$or = orClauses;
  }

  const skip = (query.page - 1) * query.limit;

  const [total, rows] = await Promise.all([
    Registration.countDocuments(filter),
    Registration.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate<{
        eventId: {
          _id: mongoose.Types.ObjectId;
          name: string;
          slug: string;
          orgId: mongoose.Types.ObjectId;
        } | null;
      }>("eventId", "name slug orgId")
      .populate<{ ticketCategoryId: { name?: string } | null }>("ticketCategoryId", "name")
      .lean(),
  ]);

  const orgIds = Array.from(
    new Set(
      rows
        .map((row) => row.eventId?.orgId?.toString())
        .filter((id): id is string => Boolean(id))
    )
  );
  const orgs =
    orgIds.length > 0
      ? await Organization.find({
          _id: { $in: orgIds.map((id) => new mongoose.Types.ObjectId(id)) },
        })
          .select("_id name")
          .lean()
      : [];
  const orgNameMap = new Map(orgs.map((o) => [o._id.toString(), o.name]));

  const registrations: AdminRegistrationItemDto[] = rows.map((row) => {
    const oid = row.eventId?.orgId?.toString() ?? "";
    return {
      id: row._id.toString(),
      registrationId: row.registrationId,
      name: row.name,
      email: row.email,
      phone: row.phone,
      quantity: row.quantity ?? 1,
      ticketCategoryName: row.ticketCategoryId?.name ?? "General Pass",
      eventId: row.eventId?._id?.toString() ?? "",
      eventName: row.eventId?.name ?? "Event",
      eventSlug: row.eventId?.slug ?? "",
      orgId: oid,
      orgName: orgNameMap.get(oid) ?? "Organization",
      createdAt: new Date(row.createdAt).toISOString(),
    };
  });

  return {
    registrations,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
