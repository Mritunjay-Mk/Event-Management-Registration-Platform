import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IPaymentAttempt extends Document {
  idempotencyKey: string;
  requestHash: string;
  razorpayOrderId?: string;
  eventId: mongoose.Types.ObjectId;
  ticketCategoryId: mongoose.Types.ObjectId;
  email: string;
  amount: number;
  quantity: number;
  currency: string;
  status: "creating" | "created" | "paid";
  registrationId?: string;
  createdAt: Date;
}

const schema = new Schema<IPaymentAttempt>(
  {
    idempotencyKey: { type: String, required: true, unique: true },
    requestHash: { type: String, required: true },
    razorpayOrderId: { type: String, unique: true, sparse: true },
    eventId: { type: Schema.Types.ObjectId, required: true, index: true },
    ticketCategoryId: { type: Schema.Types.ObjectId, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    amount: { type: Number, required: true, min: 1 },
    quantity: { type: Number, required: true, min: 1, max: 10 },
    currency: { type: String, required: true, default: "INR" },
    status: { type: String, enum: ["creating", "created", "paid"], default: "creating" },
    registrationId: { type: String },
    createdAt: { type: Date, default: Date.now, expires: 86400 },
  },
  { versionKey: false }
);

export const PaymentAttempt: Model<IPaymentAttempt> =
  mongoose.models.PaymentAttempt || mongoose.model("PaymentAttempt", schema);
