import mongoose from "mongoose";
import { Contact, type IContact } from "../models/Contact.js";

export interface UpsertContactParams {
  orgId: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  name: string;
  email: string;
  phone: string;
}

export async function upsertContactFromRegistration({
  orgId,
  eventId,
  name,
  email,
  phone,
}: UpsertContactParams): Promise<IContact> {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const cleanPhone = phone.trim();

  const updateFields: Record<string, unknown> = {
    name: cleanName,
    lastRegisteredAt: new Date(),
  };

  if (cleanPhone) {
    updateFields.phone = cleanPhone;
  }

  const contact = await Contact.findOneAndUpdate(
    { orgId, email: normalizedEmail },
    {
      $set: updateFields,
      $setOnInsert: {
        orgId,
        email: normalizedEmail,
        status: "registered",
        tags: [],
        notes: [],
        firstSourceEventId: eventId,
        ...(cleanPhone ? {} : { phone: "" }),
      },
      $inc: { eventsCount: 1 },
    },
    { upsert: true, new: true }
  );

  return contact;
}
