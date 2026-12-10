import crypto from "node:crypto";
import mongoose from "mongoose";
import { env } from "../config/env.js";

interface UnsubscribePayload { orgId: string; contactId: string }

function signature(value: string): string {
  if (!env.JWT_SECRET) throw new Error("JWT_SECRET is required for unsubscribe links");
  return crypto.createHmac("sha256", env.JWT_SECRET).update(value).digest("base64url");
}

export function createUnsubscribeToken(payload: UnsubscribePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signature(encoded)}`;
}

export function readUnsubscribeToken(token: string): UnsubscribePayload | null {
  const [encoded, provided] = token.split(".");
  if (!encoded || !provided || token.length > 1000) return null;
  const expected = signature(encoded);
  const expectedBytes = Buffer.from(expected);
  const providedBytes = Buffer.from(provided);
  if (expectedBytes.length !== providedBytes.length || !crypto.timingSafeEqual(expectedBytes, providedBytes)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as UnsubscribePayload;
    if (!mongoose.isValidObjectId(payload.orgId) || !mongoose.isValidObjectId(payload.contactId)) return null;
    return payload;
  } catch {
    return null;
  }
}
