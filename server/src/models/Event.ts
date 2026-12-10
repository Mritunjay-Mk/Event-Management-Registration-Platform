import mongoose, { Schema, type Document, type Model } from "mongoose";

export type EventMode = "online" | "offline";
export type EventStatus = "draft" | "published" | "unpublished" | "cancelled";
export type LandingTemplate = "classic" | "modern";
export type LandingSectionType =
  | "about"
  | "schedule"
  | "speakers"
  | "sponsors"
  | "venue"
  | "faqs"
  | "contact";
export type FormFieldType =
  | "text"
  | "textarea"
  | "email"
  | "phone"
  | "number"
  | "dropdown"
  | "radio"
  | "checkbox"
  | "date";

export interface ILandingSection {
  id: string;
  type: LandingSectionType;
  title: string;
  visible: boolean;
  order: number;
  content: unknown;
}

export interface IFormField {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options: string[];
  placeholder: string;
  order: number;
  validation?: {
    min?: number;
    max?: number;
    minLength?: number;
    maxLength?: number;
  };
}

export interface IEvent extends Document {
  _id: mongoose.Types.ObjectId;
  orgId: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  category: string;
  date?: Date;
  dateFormatted?: string;
  startTime: string;
  endTime: string;
  mode: EventMode;
  venue: string;
  onlineLink: string;
  organizer: {
    name: string;
    email: string;
    phone: string;
  };
  contactInfo: string;
  bannerUrl: string;
  logoUrl: string;
  status: EventStatus;
  registrationsClosed: boolean;
  registrationStart?: Date;
  registrationEnd?: Date;
  maxRegistrations?: number | null;
  landingPage: {
    template: LandingTemplate;
    theme: {
      primaryColor: string;
      fontFamily: string;
      bgColor: string;
    };
    heroHeading: string;
    heroSubheading: string;
    highlights: string[];
    sections: ILandingSection[];
  };
  formFields: IFormField[];
  createdAt: Date;
  updatedAt: Date;
}

const landingSectionSchema = new Schema<ILandingSection>(
  {
    id: { type: String, required: true },
    type: {
      type: String,
      enum: ["about", "schedule", "speakers", "sponsors", "venue", "faqs", "contact"],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    visible: { type: Boolean, default: true },
    order: { type: Number, required: true, default: 0 },
    content: { type: Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

const formFieldSchema = new Schema<IFormField>(
  {
    id: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: [
        "text",
        "textarea",
        "email",
        "phone",
        "number",
        "dropdown",
        "radio",
        "checkbox",
        "date",
      ],
      required: true,
    },
    required: { type: Boolean, default: false },
    options: { type: [String], default: [] },
    placeholder: { type: String, default: "" },
    order: { type: Number, required: true, default: 0 },
    validation: {
      min: { type: Number },
      max: { type: Number },
      minLength: { type: Number },
      maxLength: { type: Number },
    },
  },
  { _id: false }
);

const eventSchema = new Schema<IEvent>(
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
    slug: {
      type: String,
      required: true,
      unique: true,
      index: true,
      lowercase: true,
      trim: true,
    },
    description: { type: String, default: "" },
    category: { type: String, default: "" },
    date: { type: Date },
    dateFormatted: { type: String, trim: true, match: /^\d{2}-\d{2}-\d{4}$/ },
    startTime: { type: String, default: "" },
    endTime: { type: String, default: "" },
    mode: {
      type: String,
      enum: ["online", "offline"],
      default: "offline",
    },
    venue: { type: String, default: "" },
    onlineLink: { type: String, default: "" },
    organizer: {
      name: { type: String, default: "" },
      email: { type: String, default: "" },
      phone: { type: String, default: "" },
    },
    contactInfo: { type: String, default: "" },
    bannerUrl: { type: String, default: "" },
    logoUrl: { type: String, default: "" },
    status: {
      type: String,
      enum: ["draft", "published", "unpublished", "cancelled"],
      default: "draft",
    },
    registrationsClosed: {
      type: Boolean,
      default: false,
    },
    registrationStart: { type: Date },
    registrationEnd: { type: Date },
    maxRegistrations: { type: Number, default: null },
    landingPage: {
      template: {
        type: String,
        enum: ["classic", "modern"],
        default: "classic",
      },
      theme: {
        primaryColor: { type: String, default: "#4f46e5" },
        fontFamily: { type: String, default: "Inter" },
        bgColor: { type: String, default: "#ffffff" },
      },
      heroHeading: { type: String, default: "" },
      heroSubheading: { type: String, default: "" },
      highlights: { type: [String], default: [] },
      sections: { type: [landingSectionSchema], default: [] },
    },
    formFields: { type: [formFieldSchema], default: [] },
  },
  {
    timestamps: true,
  }
);

export const Event: Model<IEvent> =
  mongoose.models.Event || mongoose.model<IEvent>("Event", eventSchema);
