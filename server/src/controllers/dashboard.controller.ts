import type { NextFunction, Request, Response } from "express";
import type {
  ApiResponse,
  DashboardEventSummary,
  DashboardRecentRegistration,
  DashboardStatsResponse,
} from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { Event } from "../models/Event.js";
import { Registration } from "../models/Registration.js";
import { getStartOfTodayIST } from "../utils/date.js";

export async function getDashboardStats(
  req: Request,
  res: Response<ApiResponse<DashboardStatsResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const orgId = req.org._id;
    const startOfToday = getStartOfTodayIST();

    const orgEvents = await Event.find({ orgId })
      .select("_id name slug date startTime mode venue status")
      .lean();

    const orgEventIds = orgEvents.map((event) => event._id);
    const eventNameById = new Map(
      orgEvents.map((event) => [event._id.toString(), event.name])
    );

    const activeEvents = orgEvents.filter(
      (event) => event.status === "published"
    ).length;

    const upcomingAll = orgEvents
      .filter((event) => event.date && new Date(event.date) >= startOfToday)
      .sort(
        (a, b) =>
          new Date(a.date!).getTime() - new Date(b.date!).getTime()
      );

    const pastEvents = orgEvents.filter(
      (event) => event.date && new Date(event.date) < startOfToday
    ).length;

    const topUpcoming = upcomingAll.slice(0, 5);
    const topUpcomingIds = topUpcoming.map((event) => event._id);

    let totalRegistrations = 0;
    let upcomingEvents: DashboardEventSummary[] = [];
    let recentRegistrations: DashboardRecentRegistration[] = [];

    if (orgEventIds.length > 0) {
      const [totalCount, upcomingCounts, latestRegs] = await Promise.all([
        Registration.countDocuments({ eventId: { $in: orgEventIds } }),
        topUpcomingIds.length > 0
          ? Registration.aggregate<{ _id: typeof orgId; count: number }>([
              { $match: { eventId: { $in: topUpcomingIds } } },
              { $group: { _id: "$eventId", count: { $sum: 1 } } },
            ])
          : Promise.resolve([]),
        Registration.find({ eventId: { $in: orgEventIds } })
          .sort({ createdAt: -1 })
          .limit(8)
          .populate<{ ticketCategoryId: { name?: string } | null }>(
            "ticketCategoryId",
            "name"
          )
          .lean(),
      ]);

      totalRegistrations = totalCount;

      const countByEventId = new Map(
        upcomingCounts.map((item) => [item._id.toString(), item.count])
      );

      upcomingEvents = topUpcoming.map((event) => ({
        id: event._id.toString(),
        name: event.name,
        slug: event.slug,
        date: event.date ? new Date(event.date).toISOString() : null,
        startTime: event.startTime,
        mode: event.mode,
        venue: event.venue,
        status: event.status,
        registrationsCount: countByEventId.get(event._id.toString()) ?? 0,
      }));

      recentRegistrations = latestRegs.map((reg) => ({
        id: reg._id.toString(),
        registrationId: reg.registrationId,
        name: reg.name,
        email: reg.email,
        phone: reg.phone,
        eventId: reg.eventId.toString(),
        eventName: eventNameById.get(reg.eventId.toString()) ?? "Event",
        ticketCategoryName: reg.ticketCategoryId?.name ?? "General",
        createdAt: new Date(reg.createdAt).toISOString(),
      }));
    }

    res.status(200).json({
      success: true,
      data: {
        counts: {
          totalEvents: orgEvents.length,
          activeEvents,
          totalRegistrations,
          upcomingEvents: upcomingAll.length,
          pastEvents,
        },
        upcomingEvents,
        recentRegistrations,
      },
    });
  } catch (error) {
    next(error);
  }
}
