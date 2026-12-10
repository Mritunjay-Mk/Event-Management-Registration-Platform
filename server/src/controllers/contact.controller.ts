import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import type {
  AddContactNoteInput,
  ApiResponse,
  ContactDetailResponse,
  ContactDto,
  ContactEventHistoryItemDto,
  ContactsListResponse,
  ContactsQuery,
  CreateContactInput,
  CrmContactsStatsDto,
  UpdateContactInput,
} from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { Contact, type IContact } from "../models/Contact.js";
import { Event } from "../models/Event.js";
import { Registration } from "../models/Registration.js";
import { buildCsvDocument, formatIstCsvTimestamp } from "../utils/csv.js";
import { escapeRegex } from "../utils/regex.js";

function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of tags) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 20) break;
  }

  return result;
}

function serializeContact(
  contact: IContact,
  firstSourceEventName: string | null = null
): ContactDto {
  const sortedNotes = [...(contact.notes ?? [])]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .map((note) => ({
      id: note._id ? note._id.toString() : "",
      text: note.text,
      createdAt: new Date(note.createdAt).toISOString(),
    }));

  return {
    id: contact._id.toString(),
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
    status: contact.status,
    emailMarketingConsent: contact.emailMarketingConsent ?? false,
    emailMarketingConsentAt: contact.emailMarketingConsentAt
      ? new Date(contact.emailMarketingConsentAt).toISOString()
      : null,
    tags: contact.tags ?? [],
    notes: sortedNotes,
    eventsCount: contact.eventsCount,
    lastRegisteredAt: contact.lastRegisteredAt
      ? new Date(contact.lastRegisteredAt).toISOString()
      : null,
    firstSourceEventId: contact.firstSourceEventId
      ? contact.firstSourceEventId.toString()
      : null,
    firstSourceEventName,
    createdAt: contact.createdAt.toISOString(),
    updatedAt: contact.updatedAt.toISOString(),
  };
}

async function findOwnedContactOrThrow(
  contactId: string,
  orgId: mongoose.Types.ObjectId
): Promise<IContact> {
  if (!mongoose.isValidObjectId(contactId)) {
    throw new AppError("Contact not found", 404);
  }
  const contact = await Contact.findOne({ _id: contactId, orgId });
  if (!contact) {
    throw new AppError("Contact not found", 404);
  }
  return contact;
}

async function resolveEventNameMap(
  eventIds: Array<mongoose.Types.ObjectId | undefined>
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(
    new Set(eventIds.filter(Boolean).map((id) => id!.toString()))
  );
  if (uniqueIds.length === 0) {
    return new Map();
  }

  const events = await Event.find({
    _id: { $in: uniqueIds.map((id) => new mongoose.Types.ObjectId(id)) },
  })
    .select("_id name")
    .lean();

  return new Map(events.map((e) => [e._id.toString(), e.name]));
}

function buildContactFilter(
  orgId: mongoose.Types.ObjectId,
  query: Pick<ContactsQuery, "search" | "status" | "tag">
): Record<string, unknown> {
  const filter: Record<string, unknown> = { orgId };

  if (query.status && query.status !== "all") {
    filter.status = query.status;
  }

  if (query.tag) {
    filter.tags = query.tag;
  }

  if (query.search) {
    const escaped = escapeRegex(query.search);
    const pattern = { $regex: escaped, $options: "i" };
    filter.$or = [
      { name: pattern },
      { email: pattern },
      { phone: pattern },
      { tags: pattern },
    ];
  }

  return filter;
}

export async function listContacts(
  req: Request,
  res: Response<ApiResponse<ContactsListResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const orgId = req.org._id;
    const query = req.query as unknown as ContactsQuery;
    const filter = buildContactFilter(orgId, query);
    const skip = (query.page - 1) * query.limit;

    const [total, contactDocs, statusAgg, distinctTags] = await Promise.all([
      Contact.countDocuments(filter),
      Contact.find(filter)
        .sort({ lastRegisteredAt: -1, updatedAt: -1 })
        .skip(skip)
        .limit(query.limit),
      Contact.aggregate<{ _id: string; count: number }>([
        { $match: { orgId } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Contact.distinct("tags", { orgId }),
    ]);

    const eventNameMap = await resolveEventNameMap(
      contactDocs.map((c) => c.firstSourceEventId)
    );

    const statusCounts = new Map(statusAgg.map((row) => [row._id, row.count]));
    const stats: CrmContactsStatsDto = {
      totalContacts: statusAgg.reduce((sum, row) => sum + row.count, 0),
      leadCount: statusCounts.get("lead") ?? 0,
      registeredCount: statusCounts.get("registered") ?? 0,
      attendedCount: statusCounts.get("attended") ?? 0,
      vipCount: statusCounts.get("vip") ?? 0,
    };

    const availableTags = distinctTags
      .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
      .sort((a, b) => a.localeCompare(b));

    res.status(200).json({
      success: true,
      data: {
        contacts: contactDocs.map((doc) =>
          serializeContact(
            doc,
            doc.firstSourceEventId
              ? (eventNameMap.get(doc.firstSourceEventId.toString()) ?? null)
              : null
          )
        ),
        stats,
        availableTags,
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

export async function createContact(
  req: Request,
  res: Response<ApiResponse<{ contact: ContactDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const input = req.body as CreateContactInput;
    const normalizedEmail = input.email.trim().toLowerCase();

    const existing = await Contact.exists({
      orgId: req.org._id,
      email: normalizedEmail,
    });
    if (existing) {
      throw new AppError(
        "A contact with this email already exists in your CRM",
        409
      );
    }

    const contact = await Contact.create({
      orgId: req.org._id,
      name: input.name.trim(),
      email: normalizedEmail,
      phone: input.phone.trim(),
      status: input.status ?? "lead",
      emailMarketingConsent: input.emailMarketingConsent ?? false,
      emailMarketingConsentAt: input.emailMarketingConsent ? new Date() : null,
      tags: normalizeTags(input.tags ?? []),
      notes: [],
      eventsCount: 0,
    });

    res.status(201).json({
      success: true,
      data: { contact: serializeContact(contact, null) },
    });
  } catch (error) {
    next(error);
  }
}

export async function getContactById(
  req: Request,
  res: Response<ApiResponse<ContactDetailResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const [contact, orgEvents] = await Promise.all([
      findOwnedContactOrThrow(req.params.id, req.org._id),
      Event.find({ orgId: req.org._id }).select("_id name slug date").lean(),
    ]);
    const orgEventIds = orgEvents.map((e) => e._id);

    const sourceEventName = contact.firstSourceEventId
      ? (orgEvents.find(
          (e) => e._id.toString() === contact.firstSourceEventId?.toString()
        )?.name ?? null)
      : null;

    const regRows =
      orgEventIds.length > 0
        ? await Registration.find({
            eventId: { $in: orgEventIds },
            $or: [{ contactId: contact._id }, { email: contact.email }],
          })
            .sort({ createdAt: -1 })
            .populate<{
              eventId: {
                _id: mongoose.Types.ObjectId;
                name: string;
                slug: string;
                date?: Date | null;
              } | null;
            }>("eventId", "name slug date")
            .populate<{ ticketCategoryId: { name: string } | null }>(
              "ticketCategoryId",
              "name"
            )
            .lean()
        : [];

    const registrations: ContactEventHistoryItemDto[] = regRows
      .filter((row) => row.eventId !== null)
      .map((row) => ({
        id: row._id.toString(),
        registrationId: row.registrationId,
        eventId: row.eventId!._id.toString(),
        eventName: row.eventId!.name,
        eventSlug: row.eventId!.slug,
        eventDate: row.eventId!.date
          ? new Date(row.eventId!.date).toISOString()
          : null,
        ticketCategoryName: row.ticketCategoryId?.name ?? "General Pass",
        createdAt: new Date(row.createdAt).toISOString(),
      }));

    res.status(200).json({
      success: true,
      data: {
        contact: serializeContact(contact, sourceEventName),
        registrations,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateContact(
  req: Request,
  res: Response<ApiResponse<{ contact: ContactDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const contact = await findOwnedContactOrThrow(req.params.id, req.org._id);
    const updates = req.body as UpdateContactInput;

    if (updates.name !== undefined) contact.name = updates.name.trim();
    if (updates.phone !== undefined) contact.phone = updates.phone.trim();
    if (updates.status !== undefined) contact.status = updates.status;
    if (updates.emailMarketingConsent !== undefined) {
      contact.emailMarketingConsent = updates.emailMarketingConsent;
      contact.emailMarketingConsentAt = updates.emailMarketingConsent
        ? (contact.emailMarketingConsentAt ?? new Date())
        : null;
    }
    if (updates.tags !== undefined) contact.tags = normalizeTags(updates.tags);

    await contact.save();

    const nameMap = await resolveEventNameMap([contact.firstSourceEventId]);
    const sourceEventName = contact.firstSourceEventId
      ? (nameMap.get(contact.firstSourceEventId.toString()) ?? null)
      : null;

    res.status(200).json({
      success: true,
      data: { contact: serializeContact(contact, sourceEventName) },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteContact(
  req: Request,
  res: Response<ApiResponse<{ message: string }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const contact = await findOwnedContactOrThrow(req.params.id, req.org._id);

    await Promise.all([
      Registration.updateMany(
        { contactId: contact._id },
        { $unset: { contactId: "" } }
      ),
      contact.deleteOne(),
    ]);

    res.status(200).json({
      success: true,
      data: { message: "Contact removed from CRM" },
    });
  } catch (error) {
    next(error);
  }
}

export async function addContactNote(
  req: Request,
  res: Response<ApiResponse<{ contact: ContactDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const contact = await findOwnedContactOrThrow(req.params.id, req.org._id);
    const { text } = req.body as AddContactNoteInput;

    contact.notes.push({
      text: text.trim(),
      createdAt: new Date(),
    });
    await contact.save();

    const nameMap = await resolveEventNameMap([contact.firstSourceEventId]);
    const sourceEventName = contact.firstSourceEventId
      ? (nameMap.get(contact.firstSourceEventId.toString()) ?? null)
      : null;

    res.status(201).json({
      success: true,
      data: { contact: serializeContact(contact, sourceEventName) },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteContactNote(
  req: Request,
  res: Response<ApiResponse<{ contact: ContactDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const contact = await findOwnedContactOrThrow(req.params.id, req.org._id);
    const { noteId } = req.params;
    if (!mongoose.isValidObjectId(noteId)) {
      throw new AppError("Note not found", 404);
    }

    const beforeLength = contact.notes.length;
    contact.notes = contact.notes.filter(
      (note) => note._id?.toString() !== noteId
    );
    if (contact.notes.length === beforeLength) {
      throw new AppError("Note not found", 404);
    }

    await contact.save();

    const nameMap = await resolveEventNameMap([contact.firstSourceEventId]);
    const sourceEventName = contact.firstSourceEventId
      ? (nameMap.get(contact.firstSourceEventId.toString()) ?? null)
      : null;

    res.status(200).json({
      success: true,
      data: { contact: serializeContact(contact, sourceEventName) },
    });
  } catch (error) {
    next(error);
  }
}

export async function exportContactsCsv(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const query = req.query as unknown as ContactsQuery;
    const filter = buildContactFilter(req.org._id, query);

    const docs = await Contact.find(filter)
      .sort({ lastRegisteredAt: -1, updatedAt: -1 })
      .lean();

    const eventNameMap = await resolveEventNameMap(
      docs.map((doc) => doc.firstSourceEventId)
    );

    const headers = [
      "Name",
      "Email",
      "Phone",
      "Status",
      "Tags",
      "Events Count",
      "First Source Event",
      "Last Registered (IST)",
      "Notes Count",
      "Added On (IST)",
    ];

    const rowsData = docs.map((doc) => [
      doc.name,
      doc.email,
      doc.phone,
      doc.status,
      doc.tags ?? [],
      doc.eventsCount,
      doc.firstSourceEventId
        ? (eventNameMap.get(doc.firstSourceEventId.toString()) ?? "")
        : "",
      doc.lastRegisteredAt ? formatIstCsvTimestamp(doc.lastRegisteredAt) : "",
      (doc.notes ?? []).length,
      formatIstCsvTimestamp(doc.createdAt),
    ]);

    const safeOrgName =
      req.org.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "organization";

    const csvContent = buildCsvDocument(headers, rowsData);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeOrgName}-contacts.csv"`
    );
    res.status(200).send(csvContent);
  } catch (error) {
    next(error);
  }
}
