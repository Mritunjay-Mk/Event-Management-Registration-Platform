import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface ITicketCategory extends Document {
  _id: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  price: number;
  quantity: number;
  registeredCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const ticketCategorySchema = new Schema<ITicketCategory>(
  {
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    price: { type: Number, required: true, default: 0, min: 0, max: 10000000 },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    registeredCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

export const TicketCategory: Model<ITicketCategory> =
  mongoose.models.TicketCategory ||
  mongoose.model<ITicketCategory>("TicketCategory", ticketCategorySchema);
