import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IRegistration extends Document {
  _id: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  ticketCategoryId: mongoose.Types.ObjectId;
  registrationId: string;
  data: Record<string, unknown>;
  name: string;
  email: string;
  phone: string;
  quantity: number;
  contactId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const registrationSchema = new Schema<IRegistration>(
  {
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    ticketCategoryId: {
      type: Schema.Types.ObjectId,
      ref: "TicketCategory",
      required: true,
    },
    registrationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    data: {
      type: Schema.Types.Mixed,
      default: {},
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      default: "",
      trim: true,
    },
    quantity: { type: Number, required: true, default: 1, min: 1, max: 10 },
    contactId: {
      type: Schema.Types.ObjectId,
      ref: "Contact",
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    versionKey: false,
  }
);

registrationSchema.index({ eventId: 1, email: 1 }, { unique: true });

export const Registration: Model<IRegistration> =
  mongoose.models.Registration ||
  mongoose.model<IRegistration>("Registration", registrationSchema);
