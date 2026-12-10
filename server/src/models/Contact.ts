import mongoose, { Schema, type Document, type Model } from "mongoose";

export type ContactStatus = "lead" | "registered" | "attended" | "vip" | "inactive";

export interface IContactNote {
  _id?: mongoose.Types.ObjectId;
  text: string;
  createdAt: Date;
}

export interface IContact extends Document {
  _id: mongoose.Types.ObjectId;
  orgId: mongoose.Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  tags: string[];
  status: ContactStatus;
  emailMarketingConsent: boolean;
  emailMarketingConsentAt?: Date | null;
  notes: IContactNote[];
  eventsCount: number;
  lastRegisteredAt?: Date;
  firstSourceEventId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const contactNoteSchema = new Schema<IContactNote>(
  {
    text: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const contactSchema = new Schema<IContact>(
  {
    orgId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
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
    tags: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["lead", "registered", "attended", "vip", "inactive"],
      default: "registered",
    },
    emailMarketingConsent: { type: Boolean, default: false, index: true },
    emailMarketingConsentAt: { type: Date, default: null },
    notes: {
      type: [contactNoteSchema],
      default: [],
    },
    eventsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastRegisteredAt: {
      type: Date,
    },
    firstSourceEventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
    },
  },
  {
    timestamps: true,
  }
);

contactSchema.index({ orgId: 1, email: 1 }, { unique: true });

export const Contact: Model<IContact> =
  mongoose.models.Contact || mongoose.model<IContact>("Contact", contactSchema);
