import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import type {
  ApiResponse,
  EventBasicDetailsInput,
  EventDto,
  EventListItemDto,
  EventsListResponse,
  EventsQuery,
  EventStatusActionInput,
  UpdateEventInput,
  UpdateFormFieldsInput,
  UpdateLandingPageInput,
} from "@ems/shared";
import { createDefaultFormFields } from "@ems/shared";
import { uploadBufferToCloudinary } from "../config/cloudinary.js";
import { AppError } from "../middleware/errorHandler.js";
import { Event, type IEvent } from "../models/Event.js";
import { Registration } from "../models/Registration.js";
import { TicketCategory } from "../models/TicketCategory.js";
import { generateUniqueEventSlug } from "../services/slug.js";
import { formatEventDate, parseEventDate } from "../utils/eventDate.js";
import { escapeRegex } from "../utils/regex.js";

export function serializeEvent(event: IEvent): EventDto {
  return {
    id: event._id?.toString?.() ?? "",
    orgId: event.orgId ? event.orgId.toString() : "",
    name: event.name,
    slug: event.slug,
    description: event.description,
    category: event.category,
    date: event.date ? new Date(event.date).toISOString() : null,
    dateFormatted: event.date ? event.dateFormatted ?? formatEventDate(event.date) : null,
    startTime: event.startTime,
    endTime: event.endTime,
    mode: event.mode,
    venue: event.venue,
    onlineLink: event.onlineLink,
    organizer: {
      name: event.organizer?.name ?? "",
      email: event.organizer?.email ?? "",
      phone: event.organizer?.phone ?? "",
    },
    contactInfo: event.contactInfo,
    bannerUrl: event.bannerUrl,
    logoUrl: event.logoUrl,
    status: event.status,
    registrationsClosed: event.registrationsClosed,
    registrationStart: event.registrationStart
      ? new Date(event.registrationStart).toISOString()
      : null,
    registrationEnd: event.registrationEnd
      ? new Date(event.registrationEnd).toISOString()
      : null,
    maxRegistrations: event.maxRegistrations ?? null,
    landingPage: {
      template: event.landingPage?.template ?? "modern",
      theme: {
        primaryColor: event.landingPage?.theme?.primaryColor ?? "#4f46e5",
        fontFamily: event.landingPage?.theme?.fontFamily ?? "Inter",
        bgColor: event.landingPage?.theme?.bgColor ?? "#ffffff",
      },
      heroHeading: event.landingPage?.heroHeading ?? event.name,
      heroSubheading: event.landingPage?.heroSubheading ?? "",
      highlights: event.landingPage?.highlights ?? [],
      sections: event.landingPage?.sections ?? [],
    },
    formFields: event.formFields ?? [],
    createdAt: event.createdAt ? new Date(event.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: event.updatedAt ? new Date(event.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export function serializePublicEvent(event: IEvent): EventDto {
  return {
    ...serializeEvent(event),
    onlineLink: "",
  };
}

function createDefaultLandingPage(input: EventBasicDetailsInput) {
  return {
    template: input.template,
    theme: {
      primaryColor: "#4f46e5",
      fontFamily: "Inter",
      bgColor: "#ffffff",
    },
    heroHeading: input.name,
    heroSubheading: input.category,
    highlights: [],
    sections: [
      {
        id: "about",
        type: "about" as const,
        title: "About the Event",
        visible: true,
        order: 0,
        content: { body: input.description },
      },
      {
        id: "venue",
        type: "venue" as const,
        title: input.mode === "online" ? "How to Join" : "Venue",
        visible: true,
        order: 1,
        content: {
          address: input.venue || "",
          instructions:
            input.mode === "online"
              ? "Online access link will be shared after registration."
              : "",
        },
      },
      {
        id: "contact",
        type: "contact" as const,
        title: "Contact",
        visible: true,
        order: 2,
        content: {
          email: input.organizer.email,
          phone: input.organizer.phone,
          note: input.contactInfo || "",
        },
      },
    ],
  };
}

export async function findOwnedEventOrThrow(
  eventId: string,
  orgId: mongoose.Types.ObjectId
): Promise<IEvent> {
  if (!mongoose.isValidObjectId(eventId)) {
    throw new AppError("Event not found", 404);
  }
  const event = await Event.findOne({ _id: eventId, orgId });
  if (!event) {
    throw new AppError("Event not found", 404);
  }
  return event;
}

export async function listEvents(
  req: Request,
  res: Response<ApiResponse<EventsListResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const query = req.query as unknown as EventsQuery;
    const page = query.page ?? 1;
    const limit = query.limit ?? 9;
    const filter: Record<string, unknown> = { orgId: req.org._id };

    if (query.status && query.status !== "all") {
      filter.status = query.status;
    }

    if (query.search) {
      const escaped = escapeRegex(query.search);
      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { category: { $regex: escaped, $options: "i" } },
        { venue: { $regex: escaped, $options: "i" } },
      ];
    }

    const skip = (page - 1) * limit;

    const [total, events] = await Promise.all([
      Event.countDocuments(filter),
      Event.find(filter)
        .select(
          "_id name slug category date startTime endTime mode venue bannerUrl logoUrl status registrationsClosed createdAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const eventIds = events.map((event) => event._id);
    const counts =
      eventIds.length > 0
        ? await Registration.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
            { $match: { eventId: { $in: eventIds } } },
            { $group: { _id: "$eventId", count: { $sum: 1 } } },
          ])
        : [];

    const countByEventId = new Map(
      counts.map((entry) => [entry._id.toString(), entry.count])
    );

    const items: EventListItemDto[] = events.map((event) => ({
      id: event._id.toString(),
      name: event.name,
      slug: event.slug,
      category: event.category,
      date: event.date ? new Date(event.date).toISOString() : null,
      startTime: event.startTime,
      endTime: event.endTime,
      mode: event.mode,
      venue: event.venue,
      bannerUrl: event.bannerUrl,
      logoUrl: event.logoUrl,
      status: event.status,
      registrationsClosed: event.registrationsClosed,
      registrationsCount: countByEventId.get(event._id.toString()) ?? 0,
      createdAt: new Date(event.createdAt).toISOString(),
    }));

    res.status(200).json({
      success: true,
      data: {
        events: items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createEvent(
  req: Request,
  res: Response<ApiResponse<{ event: EventDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const input = req.body as EventBasicDetailsInput;
    const slug = await generateUniqueEventSlug(input.name);

    const event = await Event.create({
      orgId: req.org._id,
      name: input.name,
      slug,
      description: input.description,
      category: input.category,
      date: parseEventDate(input.date),
      dateFormatted: formatEventDate(input.date),
      startTime: input.startTime,
      endTime: input.endTime,
      mode: input.mode,
      venue: input.mode === "offline" ? input.venue : "",
      onlineLink: input.mode === "online" ? input.onlineLink : "",
      organizer: input.organizer,
      contactInfo: input.contactInfo ?? "",
      status: "draft",
      landingPage: createDefaultLandingPage(input),
      formFields: createDefaultFormFields(),
    });

    res.status(201).json({
      success: true,
      data: { event: serializeEvent(event) },
    });
  } catch (error) {
    next(error);
  }
}

export async function getEventById(
  req: Request,
  res: Response<ApiResponse<{ event: EventDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    res.status(200).json({
      success: true,
      data: { event: serializeEvent(event) },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateEvent(
  req: Request,
  res: Response<ApiResponse<{ event: EventDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const updates = req.body as UpdateEventInput;

    if (updates.name !== undefined) event.name = updates.name;
    if (updates.description !== undefined) event.description = updates.description;
    if (updates.category !== undefined) event.category = updates.category;
    if (updates.date !== undefined) {
      event.date = parseEventDate(updates.date);
      event.dateFormatted = formatEventDate(updates.date);
    }
    if (updates.startTime !== undefined) event.startTime = updates.startTime;
    if (updates.endTime !== undefined) event.endTime = updates.endTime;
    if (updates.mode !== undefined) event.mode = updates.mode;
    if (updates.venue !== undefined) event.venue = updates.venue;
    if (updates.onlineLink !== undefined) event.onlineLink = updates.onlineLink;
    if (updates.organizer !== undefined) event.organizer = updates.organizer;
    if (updates.contactInfo !== undefined) event.contactInfo = updates.contactInfo;
    if (updates.bannerUrl !== undefined) event.bannerUrl = updates.bannerUrl;
    if (updates.logoUrl !== undefined) event.logoUrl = updates.logoUrl;

    if (event.mode === "offline" && event.venue.trim().length < 2) {
      throw new AppError("Venue is required for offline events", 400);
    }
    if (event.startTime && event.endTime && event.endTime <= event.startTime) {
      throw new AppError("End time must be after start time", 400);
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

export async function uploadEventMedia(
  req: Request,
  res: Response<ApiResponse<{ event: EventDto; url: string }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);

    const rawType = req.body?.type ?? req.query.type;
    const mediaType =
      rawType === "banner" || rawType === "logo" || rawType === "section"
        ? rawType
        : null;

    if (!mediaType) {
      throw new AppError(
        "Media type must be 'banner', 'logo', or 'section'",
        400
      );
    }

    if (!req.file) {
      throw new AppError("Please select an image file (JPG, PNG, or WebP)", 400);
    }

    const folder =
      mediaType === "section"
        ? `event-platform/events/${event._id.toString()}/sections`
        : `event-platform/events/${event._id.toString()}`;

    const uploaded = await uploadBufferToCloudinary(req.file.buffer, folder);

    if (mediaType === "banner") {
      event.bannerUrl = uploaded.url;
      await event.save();
    } else if (mediaType === "logo") {
      event.logoUrl = uploaded.url;
      await event.save();
    }

    res.status(200).json({
      success: true,
      data: {
        event: serializeEvent(event),
        url: uploaded.url,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateEventFormFields(
  req: Request,
  res: Response<ApiResponse<{ event: EventDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const { formFields } = req.body as UpdateFormFieldsInput;

    event.formFields = formFields.map((field, index) => ({
      ...field,
      options:
        field.type === "dropdown" ||
        field.type === "radio" ||
        field.type === "checkbox"
          ? field.options
          : [],
      order: index,
    }));

    await event.save();

    res.status(200).json({
      success: true,
      data: { event: serializeEvent(event) },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateEventLandingPage(
  req: Request,
  res: Response<ApiResponse<{ event: EventDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const { landingPage, description } = req.body as UpdateLandingPageInput;

    event.landingPage = {
      ...landingPage,
      sections: landingPage.sections.map((section, index) => ({
        id: section.id,
        type: section.type,
        title: section.title,
        visible: section.visible,
        order: index,
        content: section.content ?? {},
      })),
    };

    if (description !== undefined) {
      event.description = description;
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

export async function updateEventStatus(
  req: Request,
  res: Response<ApiResponse<{ event: EventDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);
    const { action } = req.body as EventStatusActionInput;

    switch (action) {
      case "publish": {
        const ticketCount = await TicketCategory.countDocuments({
          eventId: event._id,
        });
        if (ticketCount === 0) {
          throw new AppError(
            "Add at least one ticket category before publishing this event",
            400
          );
        }
        event.status = "published";
        break;
      }
      case "unpublish":
        event.status = "unpublished";
        break;
      case "cancel":
        event.status = "cancelled";
        break;
      case "close_registrations":
        event.registrationsClosed = true;
        break;
      case "reopen_registrations":
        event.registrationsClosed = false;
        break;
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

export async function deleteEvent(
  req: Request,
  res: Response<ApiResponse<{ message: string }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const event = await findOwnedEventOrThrow(req.params.id, req.org._id);

    await Promise.all([
      TicketCategory.deleteMany({ eventId: event._id }),
      Registration.deleteMany({ eventId: event._id }),
      event.deleteOne(),
    ]);

    res.status(200).json({
      success: true,
      data: { message: "Event deleted successfully" },
    });
  } catch (error) {
    next(error);
  }
}
