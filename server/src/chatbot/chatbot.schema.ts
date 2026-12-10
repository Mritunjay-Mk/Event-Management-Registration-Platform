import { z } from "zod";

export const chatbotMessageSchema = z.object({
  message: z.string().trim().min(2).max(2000),
  pageContext: z.string().trim().max(9000).optional().default(""),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    text: z.string().trim().min(1).max(2000),
  })).max(12).optional().default([]),
});

export type ChatbotMessageInput = z.infer<typeof chatbotMessageSchema>;
