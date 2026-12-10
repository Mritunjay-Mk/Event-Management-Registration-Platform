import type { NextFunction, Request, Response } from "express";
import type { ApiResponse } from "@ems/shared";
import mongoose from "mongoose";
import type { ChatbotKnowledgeDto, ChatbotKnowledgeListResponse } from "@ems/shared";
import { ChatbotKnowledge } from "../models/ChatbotKnowledge.js";
import { AppError } from "../middleware/errorHandler.js";
import { escapeRegex } from "../utils/regex.js";
import { generateChatbotReply } from "./chatbot.service.js";
import type { ChatbotMessageInput } from "./chatbot.schema.js";

function serializeKnowledgeEntry(entry: { _id: { toString(): string }; question: string; answer: string; pagePath: string; createdAt: Date; updatedAt: Date }): ChatbotKnowledgeDto {
  return {
    id: entry._id.toString(),
    question: entry.question,
    answer: entry.answer,
    pagePath: entry.pagePath,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
  };
}

export async function postChatbotMessage(
  req: Request,
  res: Response<ApiResponse<{ response: string; dataChanged: boolean }>>,
  next: NextFunction
): Promise<void> {
  try {
    const metadata = { dataChanged: false };
    const response = await generateChatbotReply(req.body as ChatbotMessageInput, req.org, metadata);
    res.status(200).json({ success: true, data: { response, dataChanged: metadata.dataChanged } });
  } catch (error) {
    next(error);
  }
}

export async function listChatbotKnowledge(
  req: Request,
  res: Response<ApiResponse<ChatbotKnowledgeListResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) throw new AppError("Authentication required", 401);
    const [entries, total] = await Promise.all([
      ChatbotKnowledge.find({ orgId: req.org._id }).sort({ updatedAt: -1 }).limit(100).lean(),
      ChatbotKnowledge.countDocuments({ orgId: req.org._id }),
    ]);
    res.status(200).json({ success: true, data: { entries: entries.map(serializeKnowledgeEntry), total } });
  } catch (error) { next(error); }
}

export async function createChatbotKnowledge(
  req: Request,
  res: Response<ApiResponse<{ entry: ChatbotKnowledgeDto }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) throw new AppError("Authentication required", 401);
    const question = String(req.body.question).trim();
    const answer = String(req.body.answer).trim();
    const pagePath = String(req.body.pagePath ?? "").trim().slice(0, 240);
    const existingEntry = await ChatbotKnowledge.findOne({ orgId: req.org._id, question: { $regex: `^${escapeRegex(question)}$`, $options: "i" } });
    if (existingEntry) {
      existingEntry.answer = answer;
      existingEntry.pagePath = pagePath;
      await existingEntry.save();
      res.status(200).json({ success: true, data: { entry: serializeKnowledgeEntry(existingEntry) } });
      return;
    }
    if (await ChatbotKnowledge.countDocuments({ orgId: req.org._id }) >= 100) {
      throw new AppError("Your chatbot can store up to 100 learning notes. Remove an old one before adding another.", 409);
    }
    const entry = await ChatbotKnowledge.create({ orgId: req.org._id, question, answer, pagePath });
    res.status(201).json({ success: true, data: { entry: serializeKnowledgeEntry(entry) } });
  } catch (error) { next(error); }
}

export async function deleteChatbotKnowledge(
  req: Request,
  res: Response<ApiResponse<{ deleted: boolean }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) throw new AppError("Authentication required", 401);
    if (!mongoose.isValidObjectId(req.params.id)) throw new AppError("Learning note not found", 404);
    const result = await ChatbotKnowledge.deleteOne({ _id: req.params.id, orgId: req.org._id });
    if (result.deletedCount !== 1) throw new AppError("Learning note not found", 404);
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (error) { next(error); }
}
