import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { customAlphabet } from "nanoid";
import {
  buildDynamicRegistrationSchema,
  getRegistrationAvailability,
  type ApiResponse,
  type EventDto,
  type PublicEventResponse,
  type PublicRegisterBodyInput,
  type RegistrationConfirmationDto,
} from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { Event } from "../models/Event.js";
import { Registration, type IRegistration } from "../models/Registration.js";
import { TicketCategory } from "../models/TicketCategory.js";
import { upsertContactFromRegistration } from "../services/crm.js";
import { sendRegistrationConfirmationEmail } from "../services/mailer.js";
import { serializePublicEvent } from "./event.controller.js";
import { serializeTicket } from "./ticket.controller.js";

const generateRegistrationCode = customAlphabet(
  "23456789ABCDEFGHJKLMNPQRSTUVWXYZ",
  8
);

async function releaseClaimedSeat(
  ticketId: mongoose.Types.ObjectId
): Promise<void> {
  await TicketCategory.updateOne(
    { _id: ticketId, registeredCount: { $gt: 0 } },
    { $inc: { registeredCount: -1 } }
  );
}

function buildRegistrationConfirmationDto(
  registration: IRegistration,
  eventDto: EventDto,
  ticketCategoryName: string
): RegistrationConfirmationDto {
  return {
    registrationId: registration.registrationId,
    name: registration.name,
    email: registration.email,
    phone: registration.phone,
    ticketCategoryName,
    createdAt: registration.createdAt.toISOString(),
    event: {
      id: eventDto.id,
      name: eventDto.name,
      slug: eventDto.slug,
      date: eventDto.date,
      startTime: eventDto.startTime,
      endTime: eventDto.endTime,
      mode: eventDto.mode,
      venue: eventDto.venue,
      onlineLink: eventDto.onlineLink,
      bannerUrl: eventDto.bannerUrl,
      logoUrl: eventDto.logoUrl,
      organizer: eventDto.organizer,
    },
  };
}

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

export async function registerForPublicEvent(
  req: Request,
  res: Response<ApiResponse<{ registration: RegistrationConfirmationDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    const slug = req.params.slug?.trim().toLowerCase();
    if (!slug) {
      throw new AppError("Event not found", 404);
    }

    const { ticketCategoryId, answers } = req.body as PublicRegisterBodyInput;
    if (!mongoose.isValidObjectId(ticketCategoryId)) {
      throw new AppError("Selected ticket category is invalid", 400);
    }

    const event = await Event.findOne({ slug, status: "published" });
    if (!event) {
      throw new AppError("Event not found", 404);
    }

    const tickets = await TicketCategory.find({ eventId: event._id }).sort({
      createdAt: 1,
    });
    const publicEvent = serializePublicEvent(event);
    const availability = getRegistrationAvailability(publicEvent, tickets);
    if (!availability.isOpen) {
      throw new AppError(availability.message, 400);
    }

    const selectedTicket = tickets.find(
      (ticket) => ticket._id.toString() === ticketCategoryId
    );
    if (!selectedTicket) {
      throw new AppError(
        "Selected ticket category was not found for this event",
        404
      );
    }

    const dynamicSchema = buildDynamicRegistrationSchema(publicEvent.formFields);
    const parsedAnswers = dynamicSchema.safeParse(answers ?? {});
    if (!parsedAnswers.success) {
      const firstMessage =
        parsedAnswers.error.errors[0]?.message || "Validation failed";
      throw new AppError(
        firstMessage,
        400,
        parsedAnswers.error.flatten().fieldErrors
      );
    }

    const validatedAnswers = parsedAnswers.data as Record<string, unknown>;
    const attendeeName = String(validatedAnswers.full_name ?? "").trim();
    const attendeeEmail = String(validatedAnswers.email ?? "")
      .trim()
      .toLowerCase();
    const attendeePhone = String(validatedAnswers.phone ?? "").trim();

    if (!attendeeName || !attendeeEmail) {
      throw new AppError("Attendee name and email are required", 400);
    }

    const existingRegistration = await Registration.exists({
      eventId: event._id,
      email: attendeeEmail,
    });
    if (existingRegistration) {
      throw new AppError(
        "This email is already registered for this event",
        409
      );
    }

    const claimedTicket = await TicketCategory.findOneAndUpdate(
      {
        _id: selectedTicket._id,
        eventId: event._id,
        $expr: { $lt: ["$registeredCount", "$quantity"] },
      },
      { $inc: { registeredCount: 1 } },
      { new: true }
    );

    if (!claimedTicket) {
      throw new AppError(`"${selectedTicket.name}" tickets are sold out`, 400);
    }

    if (event.maxRegistrations != null) {
      const totals = await TicketCategory.aggregate<{
        totalRegistered: number;
      }>([
        { $match: { eventId: event._id } },
        {
          $group: {
            _id: null,
            totalRegistered: { $sum: "$registeredCount" },
          },
        },
      ]);
      const totalRegistered = totals[0]?.totalRegistered ?? 0;
      if (totalRegistered > event.maxRegistrations) {
        await releaseClaimedSeat(claimedTicket._id);
        throw new AppError(
          "This event has reached its maximum registration capacity.",
          400
        );
      }
    }

    const registrationId = `REG-${generateRegistrationCode()}`;
    let registration: IRegistration;

    try {
      registration = await Registration.create({
        eventId: event._id,
        ticketCategoryId: claimedTicket._id,
        registrationId,
        data: validatedAnswers,
        name: attendeeName,
        email: attendeeEmail,
        phone: attendeePhone,
      });
    } catch (error) {
      await releaseClaimedSeat(claimedTicket._id);

      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000
      ) {
        const keyPattern = (error as { keyPattern?: Record<string, unknown> })
          .keyPattern;
        if (keyPattern && ("email" in keyPattern || "eventId" in keyPattern)) {
          throw new AppError(
            "This email is already registered for this event",
            409
          );
        }
      }
      throw error;
    }

    try {
      const contact = await upsertContactFromRegistration({
        orgId: event.orgId,
        eventId: event._id,
        name: attendeeName,
        email: attendeeEmail,
        phone: attendeePhone,
      });
      await Registration.updateOne(
        { _id: registration._id },
        { $set: { contactId: contact._id } }
      );
    } catch (crmError) {
      console.error("[registration] CRM contact upsert failed:", crmError);
    }

    const confirmation = buildRegistrationConfirmationDto(
      registration,
      publicEvent,
      claimedTicket.name
    );

    try {
      await sendRegistrationConfirmationEmail(confirmation);
    } catch (emailError) {
      console.error("[registration] Confirmation email failed:", emailError);
    }

    res.status(201).json({
      success: true,
      data: { registration: confirmation },
    });
  } catch (error) {
    next(error);
  }
}

export async function getPublicRegistrationConfirmation(
  req: Request,
  res: Response<ApiResponse<{ registration: RegistrationConfirmationDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    const slug = req.params.slug?.trim().toLowerCase();
    const registrationId = req.params.registrationId?.trim().toUpperCase();
    if (!slug || !registrationId) {
      throw new AppError("Registration not found", 404);
    }

    const event = await Event.findOne({ slug, status: "published" });
    if (!event) {
      throw new AppError("Event not found", 404);
    }

    const registration = await Registration.findOne({
      eventId: event._id,
      registrationId,
    });
    if (!registration) {
      throw new AppError("Registration not found", 404);
    }

    const ticket = await TicketCategory.findById(
      registration.ticketCategoryId
    ).select("name");

    const confirmation = buildRegistrationConfirmationDto(
      registration,
      serializePublicEvent(event),
      ticket?.name || "General Pass"
    );

    res.status(200).json({
      success: true,
      data: { registration: confirmation },
    });
  } catch (error) {
    next(error);
  }
}
