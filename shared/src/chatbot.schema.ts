import { z } from "zod";

export const createChatbotKnowledgeSchema = z.object({
  question: z.string().trim().min(3).max(240),
  answer: z.string().trim().min(3).max(3000),
  pagePath: z.string().trim().max(240).optional().default(""),
});

export type CreateChatbotKnowledgeInput = z.infer<typeof createChatbotKnowledgeSchema>;

export interface ChatbotKnowledgeDto {
  id: string;
  question: string;
  answer: string;
  pagePath: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatbotKnowledgeListResponse {
  entries: ChatbotKnowledgeDto[];
  total: number;
}
