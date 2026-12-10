import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IChatbotKnowledge extends Document {
  _id: mongoose.Types.ObjectId;
  orgId: mongoose.Types.ObjectId;
  question: string;
  answer: string;
  pagePath: string;
  createdAt: Date;
  updatedAt: Date;
}

const chatbotKnowledgeSchema = new Schema<IChatbotKnowledge>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    question: { type: String, required: true, trim: true, maxlength: 240 },
    answer: { type: String, required: true, trim: true, maxlength: 3000 },
    pagePath: { type: String, trim: true, maxlength: 240, default: "" },
  },
  { timestamps: true, versionKey: false }
);

chatbotKnowledgeSchema.index({ orgId: 1, updatedAt: -1 });

export const ChatbotKnowledge: Model<IChatbotKnowledge> =
  mongoose.models.ChatbotKnowledge ||
  mongoose.model<IChatbotKnowledge>("ChatbotKnowledge", chatbotKnowledgeSchema);
