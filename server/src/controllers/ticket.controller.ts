import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import type {
  ApiResponse,
  EventDto,
  EventRegistrationSettingsInput,
  TicketCategoryDto,
  TicketCategoryInput,
  UpdateTicketCategoryInput,
} from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { Registration } from "../models/Registration.js";
import { TicketCategory, type ITicketCategory } from "../models/TicketCategory.js";
import {
  findOwnedEventOrThrow,
  serializeEvent,
} from "./event.controller.js";

export function serializeTicket(ticket: ITicketCategory): TicketCategoryDto {
  return {
    id: ticket._id.toString(),
    eventId: ticket.eventId.toString(),
    name: ticket.name,
    description: ticket.description,
    price: ticket.price ?? 0,
    quantity: ticket.quantity,
    registeredCount: ticket.registeredCount,
    remainingSeats: Math.max(0, ticket.quantity - ticket.registeredCount),
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
  };
}

export async function listTickets(
  req: Request,
  res: Response<ApiResponse<{ tickets: TicketCategoryDto[] }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const tickets = await TicketCategory.find({ eventId: event._id }).sort({
      createdAt: 1,
    });

    res.status(200).json({
      success: true,
      data: { tickets: tickets.map(serializeTicket) },
    });
  } catch (error) {
    next(error);
  }
}

export async function createTicket(
  req: Request,
  res: Response<ApiResponse<{ ticket: TicketCategoryDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const input = req.body as TicketCategoryInput;

    const ticket = await TicketCategory.create({
      eventId: event._id,
      name: input.name,
      description: input.description ?? "",
      price: input.price ?? 0,
      quantity: input.quantity,
      registeredCount: 0,
    });

    res.status(201).json({
      success: true,
      data: { ticket: serializeTicket(ticket) },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateTicket(
  req: Request,
  res: Response<ApiResponse<{ ticket: TicketCategoryDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const { ticketId } = req.params;

    if (!mongoose.isValidObjectId(ticketId)) {
      throw new AppError("Ticket category not found", 404);
    }

    const ticket = await TicketCategory.findOne({
      _id: ticketId,
      eventId: event._id,
    });

    if (!ticket) {
      throw new AppError("Ticket category not found", 404);
    }

    const updates = req.body as UpdateTicketCategoryInput;
    if (updates.quantity !== undefined && updates.quantity < ticket.registeredCount) {
      throw new AppError(
        `Quantity cannot be less than already registered seats (${ticket.registeredCount})`,
        400
      );
    }

    if (updates.name !== undefined) ticket.name = updates.name;
    if (updates.description !== undefined) ticket.description = updates.description;
    if (updates.price !== undefined) ticket.price = updates.price;
    if (updates.quantity !== undefined) ticket.quantity = updates.quantity;

    await ticket.save();

    res.status(200).json({
      success: true,
      data: { ticket: serializeTicket(ticket) },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteTicket(
  req: Request,
  res: Response<ApiResponse<{ message: string }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const { ticketId } = req.params;

    if (!mongoose.isValidObjectId(ticketId)) {
      throw new AppError("Ticket category not found", 404);
    }

    const ticket = await TicketCategory.findOne({
      _id: ticketId,
      eventId: event._id,
    });

    if (!ticket) {
      throw new AppError("Ticket category not found", 404);
    }

    const hasRegistrations =
      ticket.registeredCount > 0 ||
      Boolean(await Registration.exists({ ticketCategoryId: ticket._id }));

    if (hasRegistrations) {
      throw new AppError(
        "Cannot delete a ticket category that already has registrations",
        400
      );
    }

    await ticket.deleteOne();

    res.status(200).json({
      success: true,
      data: { message: "Ticket category deleted" },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateRegistrationSettings(
  req: Request,
  res: Response<ApiResponse<{ event: EventDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const updates = req.body as EventRegistrationSettingsInput;

    if (updates.maxRegistrations !== undefined && updates.maxRegistrations !== null) {
      const currentRegistered = await Registration.countDocuments({
        eventId: event._id,
      });
      if (updates.maxRegistrations < currentRegistered) {
        throw new AppError(
          `Max registrations cannot be lower than current count (${currentRegistered})`,
          400
        );
      }
    }

    if (updates.registrationStart !== undefined) {
      event.registrationStart = updates.registrationStart
        ? new Date(updates.registrationStart)
        : undefined;
    }

    if (updates.registrationEnd !== undefined) {
      event.registrationEnd = updates.registrationEnd
        ? new Date(updates.registrationEnd)
        : undefined;
    }

    if (
      event.registrationStart &&
      event.registrationEnd &&
      event.registrationEnd <= event.registrationStart
    ) {
      throw new AppError(
        "Registration end must be after registration start",
        400
      );
    }

    if (updates.maxRegistrations !== undefined) {
      event.maxRegistrations = updates.maxRegistrations;
    }

    if (updates.registrationsClosed !== undefined) {
      event.registrationsClosed = updates.registrationsClosed;
    }

    await event.save();

    res.status(200).json({
      success: true,
      data: { event: serializeEvent(event) },
    });
  } catch (error) {
    next(error);
  }
}
