import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import crypto from "node:crypto";
import { customAlphabet } from "nanoid";
import {
  buildDynamicRegistrationSchema,
  getRegistrationAvailability,
  type ApiResponse,
  type EventDto,
  type OtpIssuedResponse,
  type PublicEventResponse,
  type PublicEventSearchItemDto,
  type PublicRegisterBodyInput,
  type PublicSendRegistrationOtpBodyInput,
  type PublicCreatePaymentOrderInput,
  type RegistrationConfirmationDto,
} from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { Event } from "../models/Event.js";
import { Registration, type IRegistration } from "../models/Registration.js";
import { TicketCategory } from "../models/TicketCategory.js";
import { PaymentAttempt } from "../models/PaymentAttempt.js";
import { env } from "../config/env.js";
import { upsertContactFromRegistration } from "../services/crm.js";
import { sendRegistrationConfirmationEmail } from "../services/mailer.js";
import { issueOtp, verifyOtpCode } from "../services/otp.js";
import { serializePublicEvent } from "./event.controller.js";
import { serializeTicket } from "./ticket.controller.js";

const generateRegistrationCode = customAlphabet(
  "23456789ABCDEFGHJKLMNPQRSTUVWXYZ",
  8
);

async function releaseClaimedSeat(
  ticketId: mongoose.Types.ObjectId,
  quantity = 1
): Promise<void> {
  await TicketCategory.updateOne(
    { _id: ticketId, registeredCount: { $gt: 0 } },
    { $inc: { registeredCount: -quantity } }
  );
}

function buildRegistrationConfirmationDto(
  registration: IRegistration,
  eventDto: EventDto,
  ticketCategoryName: string,
  quantity = 1
): RegistrationConfirmationDto {
  return {
    registrationId: registration.registrationId,
    name: registration.name,
    email: registration.email,
    phone: registration.phone,
    ticketCategoryName,
    quantity,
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

export async function searchPublicEvents(
  req: Request,
  res: Response<ApiResponse<{ events: PublicEventSearchItemDto[] }>>,
  next: NextFunction
): Promise<void> {
  try {
    const query = String(req.query.query ?? "").trim().slice(0, 100);
    if (query.length === 1) {
      throw new AppError("Enter at least 2 characters to search events.", 400);
    }

    const filter: Record<string, unknown> = { status: "published" };
    if (query.length >= 2) {
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { category: { $regex: escaped, $options: "i" } },
        { description: { $regex: escaped, $options: "i" } },
      ];
    }

    const matchingEvents = await Event.find(filter)
      .select("name slug category date status registrationsClosed registrationStart registrationEnd maxRegistrations")
      .sort({ date: 1 })
      .limit(8);
    const searchResults = await Promise.all(
      matchingEvents.map(async (event) => {
        const ticketCategories = await TicketCategory.find({ eventId: event._id }).sort({ createdAt: 1 });
        return {
          slug: event.slug,
          name: event.name,
          category: event.category,
          date: event.date ? new Date(event.date).toISOString() : null,
          tickets: ticketCategories.map(serializeTicket),
          availability: getRegistrationAvailability(
            {
              status: event.status,
              registrationsClosed: event.registrationsClosed,
              registrationStart: event.registrationStart ? new Date(event.registrationStart).toISOString() : null,
              registrationEnd: event.registrationEnd ? new Date(event.registrationEnd).toISOString() : null,
              maxRegistrations: event.maxRegistrations ?? null,
            },
            ticketCategories
          ),
        };
      })
    );
    res.status(200).json({ success: true, data: { events: searchResults } });
  } catch (error) {
    next(error);
  }
}

async function prepareValidatedPublicRegistration(
  rawSlug: string | undefined,
  body: PublicSendRegistrationOtpBodyInput
) {
  const slug = rawSlug?.trim().toLowerCase();
  if (!slug) {
    throw new AppError("Event not found", 404);
  }

  const { ticketCategoryId, answers, quantity = 1 } = body;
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
  if (quantity > 1 && (selectedTicket.price ?? 0) <= 0) {
    throw new AppError("Multiple seats are available only for paid tickets", 400);
  }
  if (selectedTicket.registeredCount + quantity > selectedTicket.quantity) {
    throw new AppError(`"${selectedTicket.name}" tickets are sold out`, 400);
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

  return {
    event,
    publicEvent,
    selectedTicket,
    validatedAnswers,
    attendeeName,
    attendeeEmail,
    attendeePhone,
    quantity,
  };
}

export async function sendEventRegistrationOtp(
  req: Request,
  res: Response<ApiResponse<OtpIssuedResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as PublicSendRegistrationOtpBodyInput;
    const { event, attendeeEmail } = await prepareValidatedPublicRegistration(
      req.params.slug,
      body
    );

    const issued = await issueOtp({
      email: attendeeEmail,
      purpose: "event_registration",
      scopeKey: event._id.toString(),
      contextLabel: event.name,
    });

    res.status(200).json({
      success: true,
      data: {
        ...issued,
        message: "Verification OTP sent to your email.",
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createPublicPaymentOrder(
  req: Request,
  res: Response<ApiResponse<{ orderId: string; amount: number; currency: string; keyId: string }>>,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as PublicCreatePaymentOrderInput;
    const { event, selectedTicket, attendeeEmail, validatedAnswers, quantity } = await prepareValidatedPublicRegistration(req.params.slug, body);
    if (!Number.isFinite(selectedTicket.price) || selectedTicket.price <= 0) throw new AppError("This ticket does not require payment", 400);
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET || env.RAZORPAY_KEY_ID.includes("your_key")) throw new AppError("Razorpay is not configured. Please contact the event organizer.", 503);
    const amount = Math.round(selectedTicket.price * quantity * 100);
    const requestHash = crypto.createHash("sha256").update(`${event._id}:${selectedTicket._id}:${attendeeEmail}:${amount}:${quantity}:${JSON.stringify(validatedAnswers)}`).digest("hex");
    const existing = await PaymentAttempt.findOne({ idempotencyKey: body.idempotencyKey });
    if (existing) {
      if (existing.requestHash !== requestHash) throw new AppError("Payment session does not match this registration", 409);
      if (!existing.razorpayOrderId) throw new AppError("Payment order is initializing. Retry in a moment.", 409);
      res.status(200).json({ success: true, data: { orderId: existing.razorpayOrderId, amount: existing.amount, currency: existing.currency, keyId: env.RAZORPAY_KEY_ID } });
      return;
    }
    await verifyOtpCode({ email: attendeeEmail, purpose: "event_registration", scopeKey: event._id.toString(), otp: body.otp, consume: true });
    try {
      await PaymentAttempt.create({ idempotencyKey: body.idempotencyKey, requestHash, eventId: event._id, ticketCategoryId: selectedTicket._id, email: attendeeEmail, amount, quantity, currency: "INR", status: "creating", expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new AppError("Payment order is initializing. Retry in a moment.", 409);
      throw error;
    }
    const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64");
    let response: globalThis.Response;
    try {
      response = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
        body: JSON.stringify({ amount, currency: "INR", receipt: body.idempotencyKey.replace(/-/g, "").slice(0, 40), notes: { eventId: event._id.toString(), ticketId: selectedTicket._id.toString(), email: attendeeEmail, quantity: String(quantity) } }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      await PaymentAttempt.deleteOne({ idempotencyKey: body.idempotencyKey, status: "creating" });
      throw new AppError("Payment provider could not be reached. Please retry.", 502);
    }
    const order = await response.json().catch(() => null) as { id?: string; amount?: number; currency?: string } | null;
    if (!response.ok || !order || !order.id || order.amount !== amount || order.currency !== "INR") {
      await PaymentAttempt.deleteOne({ idempotencyKey: body.idempotencyKey, status: "creating" });
      throw new AppError("Payment provider could not create the order. Please retry.", 502);
    }
    await PaymentAttempt.updateOne({ idempotencyKey: body.idempotencyKey, status: "creating" }, { $set: { razorpayOrderId: order.id, status: "created" } });
    res.status(201).json({ success: true, data: { orderId: order.id, amount, currency: "INR", keyId: env.RAZORPAY_KEY_ID } });
  } catch (error) { next(error); }
}

export async function registerForPublicEvent(
  req: Request,
  res: Response<ApiResponse<{ registration: RegistrationConfirmationDto }>>,
  next: NextFunction
): Promise<void> {
  let reservedPaymentAttemptId: mongoose.Types.ObjectId | null = null;
  let registrationCreated = false;
  try {
    const body = req.body as PublicRegisterBodyInput;
    const {
      event,
      publicEvent,
      selectedTicket,
      validatedAnswers,
      attendeeName,
      attendeeEmail,
      attendeePhone,
      quantity,
    } = await prepareValidatedPublicRegistration(req.params.slug, body);

    if ((selectedTicket.price ?? 0) > 0) {
      const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = body;
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !env.RAZORPAY_KEY_SECRET) throw new AppError("Complete payment to register for this ticket", 402);
      const attempt = await PaymentAttempt.findOne({ razorpayOrderId, eventId: event._id, ticketCategoryId: selectedTicket._id, email: attendeeEmail });
      if (!attempt || attempt.amount !== Math.round(selectedTicket.price * quantity * 100) || attempt.quantity !== quantity) throw new AppError("Payment order does not match this ticket", 400);
      const requestHash = crypto.createHash("sha256").update(`${event._id}:${selectedTicket._id}:${attendeeEmail}:${attempt.amount}:${quantity}:${JSON.stringify(validatedAnswers)}`).digest("hex");
      if (attempt.requestHash !== requestHash) throw new AppError("Payment order does not match registration details", 400);
      const expected = crypto.createHmac("sha256", env.RAZORPAY_KEY_SECRET).update(`${razorpayOrderId}|${razorpayPaymentId}`).digest("hex");
      const expectedBuffer = Buffer.from(expected);
      const receivedBuffer = Buffer.from(razorpaySignature);
      if (expectedBuffer.length !== receivedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)) throw new AppError("Payment signature verification failed", 400);
      const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64");
      let paymentResponse: globalThis.Response;
      try {
        paymentResponse = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
          headers: { Authorization: `Basic ${auth}` },
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        throw new AppError("Payment provider could not be reached. Please retry registration.", 502);
      }
      const payment = await paymentResponse.json().catch(() => null) as { order_id?: string; amount?: number; currency?: string; status?: string } | null;
      if (!paymentResponse.ok || !payment || payment.order_id !== razorpayOrderId || payment.amount !== attempt.amount || payment.currency !== "INR" || payment.status !== "captured") throw new AppError("Payment has not been captured", 402);
      if (attempt.status === "paid" && attempt.registrationId) throw new AppError("This payment has already been used for a registration", 409);
      const reservedAttempt = await PaymentAttempt.findOneAndUpdate(
        { _id: attempt._id, status: "created" },
        { $set: { status: "processing" } },
        { new: true }
      );
      if (!reservedAttempt) throw new AppError("This payment is already being processed or has been used. Please wait and check your confirmation.", 409);
      reservedPaymentAttemptId = reservedAttempt._id;
    } else {
      if (body.razorpayOrderId || body.razorpayPaymentId || body.razorpaySignature) throw new AppError("Unexpected payment details for a free ticket", 400);
      if (quantity !== 1) throw new AppError("Free registrations are limited to one seat per registration", 400);
      await verifyOtpCode({ email: attendeeEmail, purpose: "event_registration", scopeKey: event._id.toString(), otp: body.otp, consume: true });
    }

    const claimedTicket = await TicketCategory.findOneAndUpdate(
      {
        _id: selectedTicket._id,
        eventId: event._id,
        $expr: { $lte: [{ $add: ["$registeredCount", quantity] }, "$quantity"] },
      },
      { $inc: { registeredCount: quantity } },
      { new: true }
    );

    if (!claimedTicket) {
      if (reservedPaymentAttemptId) {
        await PaymentAttempt.updateOne({ _id: reservedPaymentAttemptId, status: "processing" }, { $set: { status: "refund_required" }, $unset: { expiresAt: 1 } });
        throw new AppError(`Payment was captured, but “${selectedTicket.name}” sold out before the seat could be reserved. Contact the organizer to arrange a refund.`, 409);
      }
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
        await releaseClaimedSeat(claimedTicket._id, quantity);
        if (reservedPaymentAttemptId) {
          await PaymentAttempt.updateOne({ _id: reservedPaymentAttemptId, status: "processing" }, { $set: { status: "refund_required" }, $unset: { expiresAt: 1 } });
          throw new AppError("Payment was captured, but the event reached its registration limit. Contact the organizer to arrange a refund.", 409);
        }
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
        quantity,
      });
    } catch (error) {
      await releaseClaimedSeat(claimedTicket._id, quantity);

      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000
      ) {
        const keyPattern = (error as { keyPattern?: Record<string, unknown> })
          .keyPattern;
        if (keyPattern && ("email" in keyPattern || "eventId" in keyPattern)) {
          if (reservedPaymentAttemptId) {
            await PaymentAttempt.updateOne({ _id: reservedPaymentAttemptId, status: "processing" }, { $set: { status: "refund_required" }, $unset: { expiresAt: 1 } });
            throw new AppError("Payment was captured, but this email is already registered for the event. Contact the organizer to arrange a refund.", 409);
          }
          throw new AppError(
            "This email is already registered for this event",
            409
          );
        }
      }
      throw error;
    }
    registrationCreated = true;

    const confirmation = buildRegistrationConfirmationDto(
      registration,
      publicEvent,
      claimedTicket.name,
      quantity
    );

    if (reservedPaymentAttemptId) {
      await PaymentAttempt.updateOne({ _id: reservedPaymentAttemptId, status: "processing" }, { $set: { status: "paid", registrationId } });
    }

    const [crmResult, emailResult] = await Promise.allSettled([
      (async () => {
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
      })(),
      sendRegistrationConfirmationEmail(confirmation),
    ]);

    if (crmResult.status === "rejected") {
      console.error("[registration] CRM contact upsert failed", crmResult.reason instanceof Error ? crmResult.reason.name : "UnknownError");
    }
    if (emailResult.status === "rejected") {
      console.error("[registration] Confirmation email failed", emailResult.reason instanceof Error ? emailResult.reason.name : "UnknownError");
    }

    res.status(201).json({
      success: true,
      data: { registration: confirmation },
    });
  } catch (error) {
    // Keep failed paid attempts reserved. Releasing them blindly could allow the same
    // captured Razorpay payment to create a second registration on a retry.
    if (reservedPaymentAttemptId && !registrationCreated) {
      try {
        await PaymentAttempt.updateOne(
          { _id: reservedPaymentAttemptId, status: "processing" },
          { $set: { status: "refund_required" }, $unset: { expiresAt: 1 } }
        );
      } catch {
        console.error("[payment] Failed to persist refund_required state; reconciliation is urgent.");
      }
      console.error("[payment] A verified payment did not finish registration; attempt remains reserved for reconciliation.");
    }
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
      ticket?.name || "General Pass",
      registration.quantity ?? 1
    );

    res.status(200).json({
      success: true,
      data: { registration: confirmation },
    });
  } catch (error) {
    next(error);
  }
}
