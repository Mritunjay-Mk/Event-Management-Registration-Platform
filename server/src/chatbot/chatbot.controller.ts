import type { NextFunction, Request, Response } from "express";
import type { ApiResponse } from "@ems/shared";
import { generateChatbotReply } from "./chatbot.service.js";
import type { ChatbotMessageInput } from "./chatbot.schema.js";

export async function postChatbotMessage(
  req: Request,
  res: Response<ApiResponse<{ response: string }>>,
  next: NextFunction
): Promise<void> {
  try {
    const response = await generateChatbotReply(req.body as ChatbotMessageInput, req.org);
    res.status(200).json({ success: true, data: { response } });
  } catch (error) {
    next(error);
  }
}
