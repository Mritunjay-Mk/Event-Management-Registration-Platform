import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import {
  LOCKED_FORM_FIELD_IDS,
  type ApiResponse,
  type EventAnalyticsDto,
  type EventDailyRegistrationPoint,
  type EventRegistrationItemDto,
  type EventRegistrationsQuery,
  type EventRegistrationsResponse,
} from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { Registration } from "../models/Registration.js";
import { TicketCategory } from "../models/TicketCategory.js";
import { getStartOfTodayIST } from "../utils/date.js";
import { escapeRegex } from "../utils/regex.js";
import { findOwnedEventOrThrow } from "./event.controller.js";

function buildRegistrationFilter(
  eventId: mongoose.Types.ObjectId,
  query: Pick<EventRegistrationsQuery, "search" | "ticketCategoryId">
): Record<string, unknown> {
  const filter: Record<string, unknown> = { eventId };

  if (query.ticketCategoryId) {
    if (!mongoose.isValidObjectId(query.ticketCategoryId)) {
      throw new AppError("Invalid ticket category filter", 400);
    }
    filter.ticketCategoryId = new mongoose.Types.ObjectId(
      query.ticketCategoryId
    );
  }

  if (query.search) {
    const escaped = escapeRegex(query.search);
    const pattern = { $regex: escaped, $options: "i" };
    filter.$or = [
      { name: pattern },
      { email: pattern },
      { phone: pattern },
      { registrationId: pattern },
    ];
  }

  return filter;
}

function escapeCsvCell(value: unknown): string {
  const raw = Array.isArray(value)
    ? value.map(String).join("; ")
    : value === null || value === undefined
      ? ""
      : String(value);

  const safeValue = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
  return safeValue;
}

function formatIstCsvTimestamp(date: Date): string {
  return `${new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(new Date(date))} IST`;
}

export async function getEventAnalytics(
  req: Request,
  res: Response<ApiResponse<{ analytics: EventAnalyticsDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const startOfToday = getStartOfTodayIST();

    const [tickets, totalRegistrations, todayRegistrations, dailyRows] =
      await Promise.all([
        TicketCategory.find({ eventId: event._id })
          .sort({ createdAt: 1 })
          .lean(),
        Registration.countDocuments({ eventId: event._id }),
        Registration.countDocuments({
          eventId: event._id,
          createdAt: { $gte: startOfToday },
        }),
        Registration.aggregate<{ _id: string; count: number }>([
          { $match: { eventId: event._id } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: "Asia/Kolkata",
                },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: -1 } },
          { $limit: 14 },
        ]),
      ]);

    const ticketBreakdown = tickets.map((ticket) => {
      const remainingSeats = Math.max(
        0,
        ticket.quantity - ticket.registeredCount
      );
      const fillPercent =
        ticket.quantity > 0
          ? Math.min(
              100,
              Math.round((ticket.registeredCount / ticket.quantity) * 100)
            )
          : 0;

      return {
        id: ticket._id.toString(),
        name: ticket.name,
        quantity: ticket.quantity,
        registeredCount: ticket.registeredCount,
        remainingSeats,
        fillPercent,
      };
    });

    const ticketQuantitySum = tickets.reduce((sum, t) => sum + t.quantity, 0);
    const totalCapacity =
      event.maxRegistrations != null
        ? Math.min(ticketQuantitySum, event.maxRegistrations)
        : ticketQuantitySum;
    const remainingSeats = Math.max(0, totalCapacity - totalRegistrations);
    const fillRatePercent =
      totalCapacity > 0
        ? Math.min(100, Math.round((totalRegistrations / totalCapacity) * 100))
        : 0;

    const dailyTrend: EventDailyRegistrationPoint[] = dailyRows
      .slice()
      .reverse()
      .map((row) => ({
        date: row._id,
        count: row.count,
      }));

    res.status(200).json({
      success: true,
      data: {
        analytics: {
          totalRegistrations,
          totalCapacity,
          remainingSeats,
          fillRatePercent,
          todayRegistrations,
          uniqueTicketTiers: tickets.length,
          ticketBreakdown,
          dailyTrend,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function listEventRegistrations(
  req: Request,
  res: Response<ApiResponse<EventRegistrationsResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const query = req.query as unknown as EventRegistrationsQuery;
    const filter = buildRegistrationFilter(event._id, query);

    const skip = (query.page - 1) * query.limit;

    const [total, rows] = await Promise.all([
      Registration.countDocuments(filter),
      Registration.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .populate<{ ticketCategoryId: { _id: mongoose.Types.ObjectId; name: string } | null }>(
          "ticketCategoryId",
          "name"
        )
        .lean(),
    ]);

    const registrations: EventRegistrationItemDto[] = rows.map((row) => ({
      id: row._id.toString(),
      registrationId: row.registrationId,
      ticketCategoryId:
        row.ticketCategoryId?._id?.toString() ??
        String(row.ticketCategoryId ?? ""),
      ticketCategoryName: row.ticketCategoryId?.name ?? "General Pass",
      name: row.name,
      email: row.email,
      phone: row.phone,
      contactId: row.contactId ? row.contactId.toString() : null,
      data: (row.data as Record<string, unknown>) ?? {},
      createdAt: new Date(row.createdAt).toISOString(),
    }));

    res.status(200).json({
      success: true,
      data: {
        registrations,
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

export async function exportEventRegistrationsCsv(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const query = req.query as unknown as EventRegistrationsQuery;
    const filter = buildRegistrationFilter(event._id, query);

    const rows = await Registration.find(filter)
      .sort({ createdAt: -1 })
      .populate<{ ticketCategoryId: { name: string } | null }>(
        "ticketCategoryId",
        "name"
      )
      .lean();

    const lockedIds = new Set<string>(LOCKED_FORM_FIELD_IDS);
    const customFields = [...(event.formFields ?? [])]
      .filter((field) => !lockedIds.has(field.id))
      .sort((a, b) => a.order - b.order);

    const headers = [
      "Registration ID",
      "Attendee Name",
      "Email",
      "Phone",
      "Ticket Category",
      "Registered At (IST)",
      ...customFields.map((field) => field.label),
    ];

    const lines: string[] = [headers.map(escapeCsvCell).join(",")];

    for (const row of rows) {
      const answers = (row.data as Record<string, unknown>) ?? {};
      const cells: unknown[] = [
        row.registrationId,
        row.name,
        row.email,
        row.phone,
        row.ticketCategoryId?.name ?? "General Pass",
        formatIstCsvTimestamp(row.createdAt),
        ...customFields.map((field) => answers[field.id] ?? ""),
      ];
      lines.push(cells.map(escapeCsvCell).join(","));
    }

    const safeSlug = event.slug.replace(/[^a-z0-9-]/gi, "-") || "event";
    const csvContent = `\uFEFF${lines.join("\r\n")}`;

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeSlug}-registrations.csv"`
    );
    res.status(200).send(csvContent);
  } catch (error) {
    next(error);
  }
}
