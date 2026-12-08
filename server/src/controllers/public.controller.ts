import type { NextFunction, Request, Response } from "express";
import {
  getRegistrationAvailability,
  type ApiResponse,
  type EventDto,
  type PublicEventResponse,
} from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { Event } from "../models/Event.js";
import { TicketCategory } from "../models/TicketCategory.js";
import { serializePublicEvent } from "./event.controller.js";
import { serializeTicket } from "./ticket.controller.js";

export async function getPublicEventBySlug(
  req: Request,
  res: Response<ApiResponse<PublicEventResponse<EventDto>>>,
  next: NextFunction
): Promise<void> {
  try {
    const slug = req.params.slug?.trim().toLowerCase();
    if (!slug) {
      throw new AppError("Event not found", 404);
    }

    const event = await Event.findOne({ slug, status: "published" });
    if (!event) {
      throw new AppError("Event not found", 404);
    }

    const tickets = await TicketCategory.find({ eventId: event._id }).sort({
      createdAt: 1,
    });
    const publicEvent = serializePublicEvent(event);
    const serializedTickets = tickets.map(serializeTicket);
    const availability = getRegistrationAvailability(
      publicEvent,
      serializedTickets
    );

    res.status(200).json({
      success: true,
      data: {
        event: publicEvent,
        tickets: serializedTickets,
        availability,
      },
    });
  } catch (error) {
    next(error);
  }
}
