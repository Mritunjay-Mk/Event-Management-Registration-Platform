import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import type {
  AdminEventItemDto,
  AdminEventsQuery,
  AdminEventsResponse,
  AdminOrganizationItemDto,
  AdminOrganizationsQuery,
  AdminOrganizationsResponse,
  AdminOverviewResponse,
  AdminToggleOrgStatusInput,
  AdminUpdateEventStatusInput,
  ApiResponse,
} from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { Contact } from "../models/Contact.js";
import { Event } from "../models/Event.js";
import { Organization } from "../models/Organization.js";
import { Registration } from "../models/Registration.js";
import { TicketCategory } from "../models/TicketCategory.js";
import { escapeRegex } from "../utils/regex.js";

export async function getAdminOverview(
  _req: Request,
  res: Response<ApiResponse<{ overview: AdminOverviewResponse }>>,
  next: NextFunction
): Promise<void> {
  try {
    const [
      totalOrganizations,
      activeOrganizations,
      totalEvents,
      publishedEvents,
      totalRegistrations,
      totalContacts,
    ] = await Promise.all([
      Organization.countDocuments({}),
      Organization.countDocuments({ isActive: true }),
      Event.countDocuments({}),
      Event.countDocuments({ status: "published" }),
      Registration.countDocuments({}),
      Contact.countDocuments({}),
    ]);

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalOrganizations,
          activeOrganizations,
          totalEvents,
          publishedEvents,
          totalRegistrations,
          totalContacts,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function listAdminOrganizations(
  req: Request,
  res: Response<ApiResponse<AdminOrganizationsResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    const query = req.query as unknown as AdminOrganizationsQuery;
    const filter: Record<string, unknown> = {};

    if (query.status === "active") {
      filter.isActive = true;
    } else if (query.status === "inactive") {
      filter.isActive = false;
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

    const orgIds = orgDocs.map((org) => org._id);
    const orgEvents =
      orgIds.length > 0
        ? await Event.find({ orgId: { $in: orgIds } })
            .select("_id orgId")
            .lean()
        : [];

    const eventsCountByOrg = new Map<string, number>();
    const eventToOrg = new Map<string, string>();
    const eventIds: mongoose.Types.ObjectId[] = [];

    for (const evt of orgEvents) {
      const oid = evt.orgId.toString();
      eventsCountByOrg.set(oid, (eventsCountByOrg.get(oid) ?? 0) + 1);
      eventToOrg.set(evt._id.toString(), oid);
      eventIds.push(evt._id);
    }

    const regsCountByOrg = new Map<string, number>();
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

    const organizations: AdminOrganizationItemDto[] = orgDocs.map((org) => {
      const oid = org._id.toString();
      return {
        id: oid,
        name: org.name,
        email: org.email,
        phone: org.phone,
        logoUrl: org.logoUrl,
        role: org.role,
        isActive: org.isActive,
        eventsCount: eventsCountByOrg.get(oid) ?? 0,
        registrationsCount: regsCountByOrg.get(oid) ?? 0,
        createdAt: new Date(org.createdAt).toISOString(),
      };
    });

    res.status(200).json({
      success: true,
      data: {
        organizations,
        pagination: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / query.limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function toggleOrganizationStatus(
  req: Request,
  res: Response<
    ApiResponse<{ organization: { id: string; isActive: boolean } }>
  >,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Organization not found", 404);
    }

    const { isActive } = req.body as AdminToggleOrgStatusInput;
    const targetOrg = await Organization.findById(id).select("-passwordHash");
    if (!targetOrg) {
      throw new AppError("Organization not found", 404);
    }

    if (targetOrg._id.equals(req.org._id) && !isActive) {
      throw new AppError(
        "You cannot deactivate your own admin account",
        400
      );
    }

    targetOrg.isActive = isActive;
    await targetOrg.save();

    res.status(200).json({
      success: true,
      data: {
        organization: {
          id: targetOrg._id.toString(),
          isActive: targetOrg.isActive,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function listAdminEvents(
  req: Request,
  res: Response<ApiResponse<AdminEventsResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    const query = req.query as unknown as AdminEventsQuery;
    const filter: Record<string, unknown> = {};

    if (query.status && query.status !== "all") {
      filter.status = query.status;
    }

    if (query.search) {
      const escaped = escapeRegex(query.search);
      const pattern = { $regex: escaped, $options: "i" };
      filter.$or = [
        { name: pattern },
        { category: pattern },
        { slug: pattern },
        { venue: pattern },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [total, eventDocs] = await Promise.all([
      Event.countDocuments(filter),
      Event.find(filter)
        .select(
          "_id name slug orgId category date status registrationsClosed createdAt"
        )
        .populate<{ orgId: { _id: mongoose.Types.ObjectId; name: string } | null }>(
          "orgId",
          "name"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
    ]);

    const eventIds = eventDocs.map((evt) => evt._id);
    const regCounts =
      eventIds.length > 0
        ? await Registration.aggregate<{
            _id: mongoose.Types.ObjectId;
            count: number;
          }>([
            { $match: { eventId: { $in: eventIds } } },
            { $group: { _id: "$eventId", count: { $sum: 1 } } },
          ])
        : [];

    const regCountMap = new Map(
      regCounts.map((row) => [row._id.toString(), row.count])
    );

    const events: AdminEventItemDto[] = eventDocs.map((evt) => ({
      id: evt._id.toString(),
      name: evt.name,
      slug: evt.slug,
      orgId: evt.orgId?._id?.toString() ?? String(evt.orgId ?? ""),
      orgName: evt.orgId?.name ?? "Organization",
      category: evt.category,
      date: evt.date ? new Date(evt.date).toISOString() : null,
      status: evt.status,
      registrationsClosed: evt.registrationsClosed,
      registrationsCount: regCountMap.get(evt._id.toString()) ?? 0,
      createdAt: new Date(evt.createdAt).toISOString(),
    }));

    res.status(200).json({
      success: true,
      data: {
        events,
        pagination: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / query.limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function moderateAdminEventStatus(
  req: Request,
  res: Response<ApiResponse<{ event: { id: string; status: string } }>>,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Event not found", 404);
    }

    const { status } = req.body as AdminUpdateEventStatusInput;
    const event = await Event.findById(id);
    if (!event) {
      throw new AppError("Event not found", 404);
    }

    if (status === "published") {
      const ticketCount = await TicketCategory.countDocuments({
        eventId: event._id,
      });
      if (ticketCount === 0) {
        throw new AppError(
          "Cannot publish an event that has no ticket categories",
          400
        );
      }
    }

    event.status = status;
    await event.save();

    res.status(200).json({
      success: true,
      data: {
        event: {
          id: event._id.toString(),
          status: event.status,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}
