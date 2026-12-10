import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Bot, BookPlus, ChevronDown, Mic, MicOff, Volume2, VolumeX, X, Check } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { buildDynamicRegistrationSchema, type ApiResponse, type CampaignDto, type CampaignsListResponse, type EventDto, type EventListItemDto, type EventsListResponse, type OtpIssuedResponse, type PublicEventResponse, type PublicEventSearchItemDto, type RegistrationConfirmationDto, type TicketCategoryDto } from "@ems/shared";
import { DASHBOARD_STATS_KEY } from "@/hooks/useDashboard";
import { api, getErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import chatbotLogo from "./chatbotlogo.png";

type ChatMessage = { id: string; role: "user" | "assistant"; text: string; error?: boolean };
type ChatLanguage = "english" | "hinglish" | "hindi";
const welcome: ChatMessage = { id: "welcome", role: "assistant", text: "Hey there\nHow can I help you today?" };
type ChatbotLearningDraft = { question: string; answer: string; pagePath: string };

type EventDraft = {
  name: string;
  description: string;
  category: string;
  template: "classic" | "modern";
  date: string;
  startTime: string;
  endTime: string;
  mode: "online" | "offline";
  venue: string;
  onlineLink: string;
  contactInfo: string;
};
type EventWizardField = "name" | "description" | "category" | "template" | "date" | "startTime" | "endTime" | "mode" | "venue" | "onlineLink";
type BookingStage = "event" | "eventChoice" | "ticket" | "quantity" | "attendee" | "review" | "otp" | "payment";
type BookingWizard = {
  stage: BookingStage;
  query: string;
  results: PublicEventSearchItemDto[];
  selectedEvent?: PublicEventResponse<EventDto>;
  selectedTicket?: TicketCategoryDto;
  quantity: number;
  answers: Record<string, unknown>;
  fieldIndex: number;
  editingFieldFromReview?: boolean;
  email?: string;
  otp?: string;
  idempotencyKey?: string;
  paymentOrder?: { orderId: string; amount: number; currency: string; keyId: string };
};
type TicketTierWizard = {
  event: EventListItemDto;
  step: number;
  name: string;
  quantity: string;
  price: string;
};
type EventUpdateField = "name" | "description" | "category" | "date" | "startTime" | "endTime" | "mode" | "venue";
type PendingEventUpdate = { events: EventListItemDto[]; field: EventUpdateField; value: string; requestText: string };
const wizardQuestions: Record<EventWizardField, { title: string; hint: string; placeholder: string }> = {
  name: { title: "What is the event name?", hint: "Step 1 · Basic details", placeholder: "e.g. Jaipur Tech Meetup" },
  description: { title: "How would you describe the event?", hint: "Step 2 · About your event", placeholder: "Add a short description (at least 10 characters)" },
  category: { title: "Which category fits the event?", hint: "Step 3 · Event category", placeholder: "e.g. Conference, Workshop, Music" },
  template: { title: "Which event page style would you like: Classic or Modern?", hint: "Step 4 · Landing page style", placeholder: "Type classic or modern" },
  date: { title: "What date will it take place?", hint: "Step 5 · Event date", placeholder: "DD-MM-YYYY (e.g. 18-04-2027)" },
  startTime: { title: "What time does it start?", hint: "Step 6 · Start time", placeholder: "24-hour time, e.g. 10:00" },
  endTime: { title: "What time does it end?", hint: "Step 7 · End time", placeholder: "24-hour time, e.g. 17:00" },
  mode: { title: "Will it be online or in person?", hint: "Step 8 · Event format", placeholder: "Type online or offline" },
  venue: { title: "Where will the event take place?", hint: "Step 9 · Venue", placeholder: "Venue name or address" },
  onlineLink: { title: "What is the online event link?", hint: "Step 9 · Online access", placeholder: "https://..." },
};

function getWizardFields(draft: EventDraft): EventWizardField[] {
  return ["name", "description", "category", "date", "startTime", "endTime", "mode", draft.mode === "online" ? "onlineLink" : "venue"];
}

function parseDisplayDateToISO(value: string): string | null {
  const trimmedValue = value.trim();
  const match = /^(\d{1,2})[\s./-](\d{1,2})[\s./-](\d{4})$/.exec(trimmedValue)
    ?? /^(\d{2})(\d{2})(\d{4})$/.exec(trimmedValue);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const parsedDate = new Date(Date.UTC(year, month - 1, day));
  if (parsedDate.getUTCFullYear() !== year || parsedDate.getUTCMonth() !== month - 1 || parsedDate.getUTCDate() !== day) return null;
  return `${match[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatDateForChat(value: string): string {
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return isoDate ? `${isoDate[3]}-${isoDate[2]}-${isoDate[1]}` : value;
}

function parseSpokenInteger(text: string): number {
  const digits = Number(text.trim());
  if (Number.isInteger(digits)) return digits;
  const numberWords: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, ek: 1, do: 2, teen: 3, char: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10 };
  return numberWords[text.trim().toLowerCase()] ?? Number.NaN;
}

function isDirectPublishRequest(text: string): boolean {
  const cleanedText = text.trim();
  if (/\b(?:don't|do not|can't|cannot|how|why|when|where|should i|can i|not yet|still draft|failed|publish(ed)?\s+(?:kaise|kyun))\b|\b(?:nahi|nahin|nhi|mat)\b.{0,32}\b(?:publish|launch|live)\b|\b(?:publish|launch|live)\b.{0,32}\b(?:nahi|nahin|nhi|mat)\b|मत.{0,32}(?:पब्लिश|लाइव)|(?:पब्लिश|लाइव).{0,32}नहीं/iu.test(cleanedText)) return false;
  return /\b(?:publish|go live|make .{0,24} live|put .{0,24} live|launch|live\s+(?:kar|karo|kardo|krdo)|publish\s+(?:kar|karo|kardo|krdo))\b/i.test(cleanedText);
}

function getPublishTargetPhrase(text: string): string {
  return text.toLowerCase()
    .replace(/\b(?:please|i|want|would|like|to|can|could|you|publish|published|launch|go|live|make|put|it|this|ye|yeh|is|isko|isse|isey|the|my|event|now|for|me|mujhe|mujh|mere|meri|apna|apne|kar|karna|karo|kardo|krdo|do|dena|dijiye|ko|kya|hai|hain)\b/gi, " ")
    .replace(/[^a-z0-9\s-]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isEventCreationRequest(text: string): boolean {
  return /\b(?:create|make|add|new)\b.*\b(?:event|draft)\b|\b(?:event|draft)\b.*\b(?:create|make|add)\b|\b(?:event|draft)\s+(?:banao|bnao|banana|bana\s+do|bna\s+do)\b|\b(?:banao|bnao)\s+(?:event|draft)\b/i.test(text);
}

function isEventCreationCancellation(text: string): boolean {
  const expressesNegation = /\b(?:don't|dont|do not|didn't|did not|not|nahi|nahin|nhi|mat|नहीं|मत)\b/i.test(text);
  const mentionsCreation = /\b(?:add|create|make|start|banana|banane|banao|bnao|bana|bna)\b/i.test(text);
  return expressesNegation && mentionsCreation;
}

function isTicketBookingRequest(text: string, latestAssistantMessage = ""): boolean {
  const cleanedText = text.trim();
  if (!cleanedText) return false;
  if (/\b(?:organi[sz]ations?|orgs?|site[- ]?manager|admin|signup|sign\s+up|account)\b/i.test(cleanedText)) return false;
  if (isEventCreationRequest(cleanedText)) return false;

  const hasExplicitBookingPhrase =
    /\b(?:i\s+(?:want|wnat|wanna|need|would\s+like)\s+(?:to\s+)?(?:register|registration|registation|regester|book|reserve|buy)|(?:register|book)\s+(?:now|me|for|on|a\s+ticket|tickets?|seat|seats?|pass|karna|krna|karo)|(?:registration|registation|regester)\s+(?:for|on|karna|krna|karo)|(?:book|buy|purchase|reserve)\s+(?:a\s+|an\s+|the\s+)?(?:ticket|tickets|seat|seats|pass))\b/i.test(cleanedText);

  if (
    /\b(?:who|kon|kaun|how many|kitne|kitna|kitni|count|total|create|delete|update|list|show|dikhao|batao|dekho|view|check|detail|details|registered)\b/i.test(cleanedText) &&
    !hasExplicitBookingPhrase &&
    !/\b(?:book|buy|purchase|reserve)\b/i.test(cleanedText)
  ) {
    return false;
  }

  if (hasExplicitBookingPhrase) return true;

  const mentionsTicket = /\b(?:ticket|tickets|seat|seats|pass|passes|event)\b/i.test(cleanedText);
  const requestsAction = /\b(?:book|register|registra?tion|registation|regester|reserve|buy|chahiye|lena|lelo|kharid|karna|krna|karo)\b/i.test(cleanedText);
  if (mentionsTicket && requestsAction) return true;

  const assistantOfferedRegistration =
    /\/event\/[a-z0-9-]+|\b(?:register|book(?:ing)?|public registration link|which event would you like)\b/i.test(latestAssistantMessage);
  return assistantOfferedRegistration && isAffirmativeReply(cleanedText);
}

function extractEventSlugsFromText(text: string): string[] {
  const matches = [...text.matchAll(/\/event\/([a-z0-9-]+)/gi)];
  return Array.from(new Set(matches.map((match) => match[1]!.toLowerCase())));
}

function extractBookingEventQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/gi, " ")
    .replace(
      /\b(?:i|im|want|wnat|wanna|would|like|need|to|yes|yeah|yep|ok|okay|haan|han|sure|please|me|my|a|an|the|this|that|it|ye|yeh|is|us|some|any|for|on|in|at|of|ka|ki|ke|ko|mein|se|register|registered|registration|registation|regester|book|booking|reserve|buy|purchase|ticket|tickets|seat|seats|pass|passes|event|events|now|today|as|guest|mujhe|mujh|bhi|karna|krna|karo|kardo|krdo|chahiye|lena|lelo|hai|hain|ho|vip|regular|general|free|paid)\b/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
}

function formatBookingAnswerForDisplay(value: unknown): string {
  if (Array.isArray(value)) {
    return value.length ? value.join(", ") : "Skipped";
  }
  const text = String(value ?? "").trim();
  return text || "Skipped";
}

function formatBookingAnswerForInput(value: unknown): string {
  if (Array.isArray(value)) {
    return value.join(", ");
  }
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function isAddTicketCategoryRequest(text: string): boolean {
  return /\b(?:add|create|make)\b.*\b(?:ticket|category|tier)\b|\b(?:ticket|category|tier)\b.*\b(?:add|create|make)\b|\b(?:ticket|category|tier)\s+(?:banao|bnao|add\s+kar|add\s+karo|add\s+krdo|bana\s+do|bna\s+do)\b|\b(?:banao|bnao)\s+(?:ticket|category|tier)\b|टिकट\s*(?:कैटेगरी|श्रेणी)?\s*(?:जोड़|बन)/i.test(text);
}

function getRequestedEventName(text: string): string {
  return text
    .replace(/^\s*(?:(?:can|could)\s+you\s+|i\s+(?:want|need)\s+to\s+)?(?:please\s+)?(?:delete|remove|erase)\b/i, "")
    .replace(/\b(?:the|my|event|draft|named|called|it|this)\b/gi, " ")
    .replace(/[^a-z0-9\s-]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isDirectDeleteRequest(text: string): boolean {
  return /^\s*(?:(?:(?:please\s+)?(?:delete|remove|erase))\b|(?:(?:can|could)\s+you\s+|i\s+(?:want|need)\s+to\s+)(?:delete|remove|erase)\b)/i.test(text);
}

function isAffirmativeReply(text: string): boolean {
  return /^(?:(?:yes|yeah|yep|sure|okay|ok|haan|han|ha|हां|हाँ)(?:\s+(?:please|create draft|save draft|create it|save it|go ahead))?|कर दो|ड्राफ्ट बनाओ|create draft|save draft|draft banao|draft bnao|confirm|delete it|send it)[.!\s]*$/i.test(text.trim());
}

function isNegativeReply(text: string): boolean {
  return /^(?:no|nope|nah|nahi|nhi|नहीं|cancel|keep it|don't|do not)(?:\s+(?:please|keep it|as a draft|cancel))?[.!\s]*$/i.test(text.trim());
}

function getConfirmedPublishEventName(text: string): string | null {
  if (!/\b(?:is|did you mean)\s+(?:the\s+)?name\b/i.test(text)) return null;
  const quotedNames = [...text.matchAll(/["“]([^"”]+)["”]/g)];
  return quotedNames[quotedNames.length - 1]?.[1]?.trim() || null;
}

function isDraftSaveRequest(text: string): boolean {
  return /^(?:create draft|save draft|create it|save it|draft banao|draft bnao|ड्राफ्ट बनाओ|ड्राफ्ट सेव करो)[.!\s]*$/i.test(text.trim());
}

function detectChatLanguage(text: string): ChatLanguage {
  if (/[\u0900-\u097f]/u.test(text)) return "hindi";
  if (/\b(?:mujhe|mera|meri|mere|aap|tum|kaun|kon|hu|hoon|hai|hain|kya|kyun|kaise|kahan|kab|kitne|kitna|kitni|batao|btao|chahiye|nahi|nhi|haan|han|ek|banao|bnao|krdo|ka|ke|ki|ko|se|aur|mein|mai|main|abhi)\b/i.test(text)) return "hinglish";
  return "english";
}

type SpeechChunk = { text: string; language: "en-IN" | "hi-IN" };

type HindiTransliterator = { text: (text: string) => string };
type LekhaniRunner = { Transliterator: { load: (options: { model: string; json: string; words: string; rerank: string }) => Promise<HindiTransliterator> } };

let hindiTransliteratorPromise: Promise<HindiTransliterator> | null = null;

function getHindiTransliterator(): Promise<HindiTransliterator> {
  if (!hindiTransliteratorPromise) {
    const assetBaseUrl = new URL(`${import.meta.env.BASE_URL}vendor/lekhani/`, window.location.origin);
    const runnerUrl = new URL("translit.js", assetBaseUrl).href;
    hindiTransliteratorPromise = import(/* @vite-ignore */ runnerUrl).then((module: LekhaniRunner) => module.Transliterator.load({
      model: new URL("model.q4.gz", assetBaseUrl).href,
      json: new URL("model.json.gz", assetBaseUrl).href,
      words: new URL("words.bin.gz", assetBaseUrl).href,
      rerank: new URL("rerank.json", assetBaseUrl).href,
    })).catch((error: unknown) => {
      hindiTransliteratorPromise = null;
      throw error;
    });
  }
  return hindiTransliteratorPromise;
}

async function getSpeechChunks(text: string): Promise<SpeechChunk[]> {
  const cleanedText = text.replace(/\/(?:dashboard|event)\S*/g, "").trim();
  const chatLanguage = detectChatLanguage(cleanedText);
  if (chatLanguage !== "hinglish") {
    return [{ text: cleanedText, language: /[\u0900-\u097f]/u.test(cleanedText) ? "hi-IN" : "en-IN" }];
  }

  const protectedValues: string[] = [];
  const textWithProtectedValues = cleanedText.replace(/(?:https?:\/\/|www\.)[^\s]+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/gi, (value) => {
    const placeholder = `¤${protectedValues.length}¤`;
    protectedValues.push(value);
    return placeholder;
  });
  try {
    const transliterator = await getHindiTransliterator();
    const transliteratedText = transliterator.text(textWithProtectedValues);
    const restoredText = transliteratedText.replace(/¤(\d+)¤/g, (_placeholder, index: string) => protectedValues[Number(index)] ?? _placeholder);
    return [{ text: restoredText, language: "hi-IN" }];
  } catch {
    // Keep speech available if the local model cannot be loaded; no text is sent elsewhere.
    return [{ text: cleanedText, language: "hi-IN" }];
  }
}

function getLocalizedEventFieldPrompt(field: EventWizardField, language: ChatLanguage): string {
  if (language === "english") {
    if (field === "date") return "What date will it take place? Use day-month-year, for example 18-04-2027.";
    if (field === "startTime") return "What time does it start? Say 24-hour time, for example 10:00.";
    if (field === "endTime") return "What time does it end? Say 24-hour time, for example 17:00.";
    return wizardQuestions[field].title;
  }
  const hinglishPrompts: Record<EventWizardField, string> = {
    name: "Aapke event ka naam kya hai?",
    description: "Event ka short description boliye.",
    category: "Event kis category ka hai? Jaise workshop, music, ya conference.",
    template: "",
    date: "Event ki date DD-MM-YYYY format mein boliye, jaise 18-04-2027.",
    startTime: "Event kis time start hoga? 24-hour format mein boliye, jaise 10:00.",
    endTime: "Event kis time end hoga? 24-hour format mein boliye, jaise 17:00.",
    mode: "Event online hoga ya offline?",
    venue: "Event ka venue ya address boliye.",
    onlineLink: "Online event ka link boliye.",
  };
  const hindiPrompts: Record<EventWizardField, string> = {
    name: "आपके इवेंट का नाम क्या है?",
    description: "इवेंट का छोटा विवरण बताइए।",
    category: "इवेंट किस श्रेणी का है? जैसे वर्कशॉप, संगीत या कॉन्फ़्रेंस।",
    template: "",
    date: "इवेंट की तारीख DD-MM-YYYY फ़ॉर्मैट में बताइए, जैसे 18-04-2027।",
    startTime: "इवेंट किस समय शुरू होगा? 24-घंटे के प्रारूप में बताइए, जैसे 10:00।",
    endTime: "इवेंट किस समय समाप्त होगा? 24-घंटे के प्रारूप में बताइए, जैसे 17:00।",
    mode: "इवेंट ऑनलाइन होगा या ऑफलाइन?",
    venue: "इवेंट का स्थान या पता बताइए।",
    onlineLink: "ऑनलाइन इवेंट का लिंक बताइए।",
  };
  return language === "hindi" ? hindiPrompts[field] : hinglishPrompts[field];
}

function getLocalizedVoiceText(language: ChatLanguage | null, english: string, hinglish: string, hindi: string): string {
  return language === "hindi" ? hindi : language === "hinglish" ? hinglish : english;
}

function getDirectEventUpdate(text: string): { field: EventUpdateField; value: string } | null {
  if (!/\b(?:change|update|rename|edit|badal|kar\s+do|kr\s+do)\b/i.test(text)) return null;
  if (/\b(?:how do i|how can i|why should i|what does it mean|can i|should i|where do i|do not|don't|cancel)\b/i.test(text)) return null;
  const fieldPatterns: Array<[EventUpdateField, RegExp]> = [
    ["name", /\b(?:name|naam)\b/i],
    ["category", /\b(?:category|genre|type)\b/i],
    ["description", /\b(?:description|details|about)\b/i],
    ["date", /\b(?:date|tarikh)\b/i],
    ["startTime", /\bstart\s*time\b/i],
    ["endTime", /\bend\s*time\b/i],
    ["venue", /\b(?:venue|location|place)\b/i],
    ["mode", /\b(?:mode|format)\b/i],
  ];
  const matchingField = fieldPatterns.find(([, pattern]) => pattern.test(text));
  if (!matchingField) return null;
  const targetByPreposition = text.match(/\b(?:to|as)\s+(.+?)(?:\s+(?:please|now))?[.!?]*$/i)?.[1];
  const targetByHinglish = text.match(/\b(?:name|naam|category|description|venue|location)\s+(.+?)\s+(?:karna|krna)\s+(?:hai|h|he)\b/i)?.[1];
  const value = (targetByPreposition || targetByHinglish || "").trim().replace(/[.!?]+$/, "").trim();
  if (value.length < 2 || value.length > 500) return null;
  return { field: matchingField[0], value };
}

function isCampaignSendRequest(text: string): boolean {
  return /\b(?:campaign|newsletter)\b/i.test(text)
    && /\b(?:send|email|bhej(?:o|na)?|chalao)\b/i.test(text)
    && !/\b(?:how|don't|do not|not yet|should i|can i|cannot|can't|never|cancel|kaise|kyun)\b/i.test(text);
}

function isTicketInventoryRequest(text: string): boolean {
  return /\b(?:vip|general|ticket|tickets|seat|seats|capacity|available\s+seats|claimed\s+seats)\b|वीआईपी|सामान्य|टिकट|सीट|क्षमता/iu.test(text)
    && /\b(?:how many|total|count|number|seats?|tickets?|capacity|available|claimed|left|kitne|kitni|kitna|bache|bachi|remaining)\b|(?:कितने|कितनी|कितना|कुल|उपलब्ध|बाकी|बचे|बची|गिनती)/iu.test(text);
}

function getLocalizedInventoryText(text: string, english: string, hinglish: string, hindi: string): string {
  if (/[\u0900-\u097f]/u.test(text)) return hindi;
  if (/\b(?:kitne|kitni|kitna|hai|hain|bache|bachi|mere|meri|mein|ke|ki|ka)\b/i.test(text)) return hinglish;
  return english;
}

function getAutomaticPageContext(pathname: string, organizationId: string): string {
  const pageRoot = document.querySelector("main") ?? document.body;
  // Keep structural UI guidance; don't scrape buttons/card headings that can contain attendee names or CRM data.
  const pageLabels = Array.from(pageRoot.querySelectorAll("h1, h2, label, [role='tab'], summary"))
    .map((element) => element.getAttribute("aria-label") || element.textContent || "")
    .map((label) => label.replace(/\s+/g, " ").trim())
    .map((label) => label.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[email]").replace(/\+?\d(?:[\s().-]*\d){9,14}/g, "[phone]"))
    .filter((label) => label.length > 1 && label.length < 140)
    .filter((label) => !/^(open|close) chatbot$/i.test(label));
  const formFields = Array.from(pageRoot.querySelectorAll("input:not([type='hidden']), textarea, select"))
    .map((element) => {
      const field = element as HTMLInputElement;
      if (field.type === "password") return "";
      const fieldLabel = Array.from(field.labels ?? []).map((label) => label.textContent?.trim() ?? "").filter(Boolean).join(" ");
      const fieldName = fieldLabel || field.getAttribute("aria-label") || field.getAttribute("placeholder") || field.name;
      return fieldName ? `${fieldName} (${field.tagName.toLowerCase() === "select" ? "select" : field.type || field.tagName.toLowerCase()})` : "";
    })
    .filter((label) => label.length > 1 && label.length < 100);
  const currentPage = {
    path: pathname,
    title: document.title.slice(0, 120),
    labels: [...new Set([...pageLabels, ...formFields])].slice(0, 45).join(" · ").slice(0, 1100),
  };
  const storageKey = `eventcraft:chatbot-pages:${organizationId}`;
  try {
    const storedPages = JSON.parse(sessionStorage.getItem(storageKey) || "[]") as Array<typeof currentPage>;
    const pages = [...storedPages.filter((page) => page.path !== pathname), currentPage].slice(-10);
    sessionStorage.setItem(storageKey, JSON.stringify(pages));
    return JSON.stringify(pages).slice(0, 9000);
  } catch {
    return JSON.stringify([currentPage]);
  }
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

type SpeechRecognitionResultLike = { isFinal: boolean; 0: { transcript: string } };
type SpeechRecognitionEventLike = { resultIndex: number; results: ArrayLike<SpeechRecognitionResultLike> };
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

async function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Razorpay checkout"));
    document.body.appendChild(script);
  });
}

function MessageText({ text }: { text: string }) {
  const parts = text.split(/(\/(?:site-manager|event\/[a-z0-9-]+(?:\/confirmation\/[a-z0-9-]+)?|dashboard(?:\/events(?:\/(?:new|[a-f0-9]+(?:\/(?:wizard|preview))?)?)?|\/(?:contacts|campaigns|chatbot-learning|profile))?|login))/gi);
  return <>{parts.map((part, index) => /^\/(?:site-manager|event\/[a-z0-9-]+(?:\/confirmation\/[a-z0-9-]+)?|dashboard(?:\/events(?:\/(?:new|[a-f0-9]+(?:\/(?:wizard|preview))?)?)?|\/(?:contacts|campaigns|chatbot-learning|profile))?|login)$/i.test(part)
    ? <Link key={`${part}-${index}`} to={part} className="font-semibold text-indigo-700 underline">{part === "/site-manager" ? "Open Site Manager" : part.includes("/confirmation/") ? "View booking confirmation" : part.startsWith("/event/") ? "Open event registration" : part === "/login" ? "Sign in" : part.includes("/chatbot-learning") ? "Open chatbot learning" : part.includes("/contacts") ? "Open contacts" : part.includes("/campaigns") ? "Open email campaigns" : part.includes("/profile") ? "Open organization profile" : part.startsWith("/dashboard/events") ? "Open event management" : "Open dashboard"}</Link>
    : <span key={index}>{part}</span>)}</>;
}

function HoverTooltip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <span className="group/tooltip relative inline-flex">
      {children}
      <span role="tooltip" className="pointer-events-none invisible absolute bottom-full left-1/2 z-[100] mb-2 -translate-x-1/2 translate-y-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium leading-4 text-white opacity-0 shadow-lg shadow-slate-900/15 transition duration-150 group-hover/tooltip:visible group-hover/tooltip:translate-y-0 group-hover/tooltip:opacity-100 group-focus-within/tooltip:visible group-focus-within/tooltip:translate-y-0 group-focus-within/tooltip:opacity-100">
        {text}
        <span aria-hidden="true" className="absolute left-1/2 top-full h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-slate-900" />
      </span>
    </span>
  );
}

export function ChatbotWidget() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([welcome]);
  const [message, setMessage] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isVoiceConversationActive, setIsVoiceConversationActive] = useState(false);
  const [speechNotice, setSpeechNotice] = useState("");
  const [voiceSendCountdown, setVoiceSendCountdown] = useState(0);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [learningDraft, setLearningDraft] = useState<ChatbotLearningDraft | null>(null);
  const [learningError, setLearningError] = useState("");
  const [pageContext, setPageContext] = useState("");
  const [loading, setLoading] = useState(false);
  const [eventDraft, setEventDraft] = useState<EventDraft | null>(null);
  const [wizardStep, setWizardStep] = useState(0);
  const [wizardReview, setWizardReview] = useState(false);
  const [booking, setBooking] = useState<BookingWizard | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingCooldown, setBookingCooldown] = useState(0);
  const [publishOptions, setPublishOptions] = useState<EventListItemDto[] | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [ticketTierWizard, setTicketTierWizard] = useState<TicketTierWizard | null>(null);
  const [ticketTierError, setTicketTierError] = useState<string | null>(null);
  const [deleteOptions, setDeleteOptions] = useState<EventListItemDto[] | null>(null);
  const [pendingDeletion, setPendingDeletion] = useState<EventListItemDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingEventUpdate, setPendingEventUpdate] = useState<PendingEventUpdate | null>(null);
  const [eventUpdateError, setEventUpdateError] = useState<string | null>(null);
  const [campaignOptions, setCampaignOptions] = useState<CampaignDto[] | null>(null);
  const [pendingCampaignSend, setPendingCampaignSend] = useState<CampaignDto | null>(null);
  const [campaignSendError, setCampaignSendError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const speechRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceAutoSendTimeoutRef = useRef<number | null>(null);
  const voiceCountdownIntervalRef = useRef<number | null>(null);
  const voiceAutoSpeakNextRef = useRef(false);
  const autoVoiceSubmitRef = useRef(false);
  const voiceConversationActiveRef = useRef(false);
  const lastVoicePromptRef = useRef("");
  const voiceSpeechSequenceRef = useRef(0);
  const voiceLanguageRef = useRef<ChatLanguage | null>(null);
  const canSend = useMemo(() => Boolean(message.trim()) && !loading, [message, loading]);
  const currentWizardFields = eventDraft ? getWizardFields(eventDraft) : [];
  const currentWizardField = eventDraft && !wizardReview ? currentWizardFields[wizardStep] : undefined;
  const wizardProgress = eventDraft ? (wizardReview ? 100 : Math.round((wizardStep / currentWizardFields.length) * 100)) : 0;
  const bookingFields = booking?.selectedEvent ? [...booking.selectedEvent.event.formFields].sort((a, b) => a.order - b.order) : [];
  const currentBookingField = booking?.stage === "attendee" ? bookingFields[booking.fieldIndex] : undefined;
  const bookingPaid = Boolean(booking?.selectedTicket && booking.selectedTicket.price > 0);
  const bookingHasQuantity = bookingPaid;
  const bookingStepTotal = booking?.selectedEvent
    ? 2 + (bookingHasQuantity ? 1 : 0) + bookingFields.length + 2 + (bookingPaid ? 1 : 0)
    : 3;
  const bookingCompleted = !booking ? 0 : booking.stage === "event" || booking.stage === "eventChoice" ? 0
    : booking.stage === "ticket" ? 1
      : booking.stage === "quantity" ? 2
        : booking.stage === "attendee" ? 2 + (bookingHasQuantity ? 1 : 0) + booking.fieldIndex
          : booking.stage === "review" ? 2 + (bookingHasQuantity ? 1 : 0) + bookingFields.length
            : booking.stage === "otp" ? 2 + (bookingHasQuantity ? 1 : 0) + bookingFields.length + 1
              : bookingStepTotal - 1;
  const bookingProgress = booking ? Math.min(100, Math.round((bookingCompleted / bookingStepTotal) * 100)) : 0;
  const currentVoiceTaskPrompt = eventDraft
    ? wizardReview
      ? voiceLanguageRef.current === "hindi" ? `इवेंट ड्राफ्ट देखें: ${eventDraft.name}, ${eventDraft.category}, ${formatDateForChat(eventDraft.date)}, ${eventDraft.startTime} से ${eventDraft.endTime} तक। सेव करने के लिए “ड्राफ्ट बनाओ” कहें या बदलने के लिए “विवरण बदलो” कहें।`
        : voiceLanguageRef.current === "hinglish" ? `Event draft review karein: ${eventDraft.name}, ${eventDraft.category}, ${formatDateForChat(eventDraft.date)}, ${eventDraft.startTime} se ${eventDraft.endTime} tak. Save karne ke liye “create draft” ya “draft banao” boliye, details badalne ke liye “edit details” boliye.`
          : `Review your event draft: ${eventDraft.name}, ${eventDraft.category}, on ${formatDateForChat(eventDraft.date)} from ${eventDraft.startTime} to ${eventDraft.endTime}. Say “create draft” to save it, or “edit details” to change the answers.`
      : currentWizardField ? getLocalizedEventFieldPrompt(currentWizardField, voiceLanguageRef.current ?? "english") : ""
    : ticketTierWizard
      ? ticketTierWizard.step === 0
        ? getLocalizedVoiceText(voiceLanguageRef.current, `What should the ticket category be called for ${ticketTierWizard.event.name}?`, `${ticketTierWizard.event.name} ke ticket ka naam kya rakhein?`, `${ticketTierWizard.event.name} के टिकट का नाम क्या रखें?`)
        : ticketTierWizard.step === 1
          ? getLocalizedVoiceText(voiceLanguageRef.current, `How many ${ticketTierWizard.name} tickets should be available?`, `${ticketTierWizard.name} ke kitne tickets available rakhein?`, `${ticketTierWizard.name} के कितने टिकट उपलब्ध रखें?`)
          : getLocalizedVoiceText(voiceLanguageRef.current, `What is the price in rupees for ${ticketTierWizard.name}? Say zero for a free ticket.`, `${ticketTierWizard.name} ticket ka price kitna hoga? Free ke liye zero boliye.`, `${ticketTierWizard.name} टिकट की कीमत कितनी होगी? मुफ़्त के लिए शून्य बताइए।`)
      : booking
        ? booking.stage === "event" ? getLocalizedVoiceText(voiceLanguageRef.current, "Which published event would you like to book? Say the event name or category.", "Kaunsa published event book karna hai? Event ka naam ya category boliye.", "कौन-सा प्रकाशित इवेंट बुक करना है? उसका नाम या श्रेणी बताइए।")
          : booking.stage === "eventChoice" ? booking.results.length ? getLocalizedVoiceText(voiceLanguageRef.current, `Which event do you mean? ${booking.results.map((result) => result.name).join(", ")}. Say the event name.`, `Kaunsa event? ${booking.results.map((result) => result.name).join(", ")}. Event ka naam boliye.`, `कौन-सा इवेंट? ${booking.results.map((result) => result.name).join(", ")}। इवेंट का नाम बताइए।`) : getLocalizedVoiceText(voiceLanguageRef.current, "I couldn’t find that event. Say a different event name or category.", "Ye event nahi mila. Koi doosra event name ya category boliye.", "यह इवेंट नहीं मिला। कोई दूसरा नाम या श्रेणी बताइए।")
            : booking.stage === "ticket" ? getLocalizedVoiceText(voiceLanguageRef.current, `Which ticket would you like for ${booking.selectedEvent?.event.name}? ${booking.selectedEvent?.tickets.map((ticket) => `${ticket.name}, ${ticket.price > 0 ? `${ticket.price} rupees` : "free"}`).join("; ")}.`, `${booking.selectedEvent?.event.name} ke liye kaunsa ticket chahiye? ${booking.selectedEvent?.tickets.map((ticket) => `${ticket.name}, ${ticket.price > 0 ? `${ticket.price} rupaye` : "free"}`).join("; ")}.`, `${booking.selectedEvent?.event.name} के लिए कौन-सा टिकट चाहिए? ${booking.selectedEvent?.tickets.map((ticket) => `${ticket.name}, ${ticket.price > 0 ? `${ticket.price} रुपये` : "मुफ़्त"}`).join("; ")}।`)
              : booking.stage === "quantity" ? getLocalizedVoiceText(voiceLanguageRef.current, `How many ${booking.selectedTicket?.name} tickets would you like? Up to ten are allowed.`, `${booking.selectedTicket?.name} ke kitne tickets chahiye? Zyada se zyada das le sakte hain.`, `${booking.selectedTicket?.name} के कितने टिकट चाहिए? अधिकतम दस ले सकते हैं।`)
                : booking.stage === "attendee" && currentBookingField ? getLocalizedVoiceText(voiceLanguageRef.current, `${currentBookingField.label}${currentBookingField.required ? " is required" : ", or say skip"}.`, `${currentBookingField.label} boliye${currentBookingField.required ? ", ye zaroori hai" : ", ya skip boliye"}.`, `${currentBookingField.label} बताइए${currentBookingField.required ? ", यह ज़रूरी है" : ", या स्किप कहें"}।`) : booking.stage === "review" ? getLocalizedVoiceText(voiceLanguageRef.current, `Review your registration details for ${booking.selectedEvent?.event.name}. Say submit to send the verification code, or edit to change your details.`, `${booking.selectedEvent?.event.name} ki details review karein. OTP bhejne ke liye submit boliye ya change karne ke liye edit boliye.`, `${booking.selectedEvent?.event.name} का विवरण जांचें। आगे बढ़ने के लिए सबमिट कहें या बदलने के लिए एडिट कहें।`) : booking.stage === "otp" ? getLocalizedVoiceText(voiceLanguageRef.current, `Say the six digit verification code sent to ${booking.email}.`, `${booking.email} par bheja gaya six digit code boliye.`, `${booking.email} पर भेजा गया छह अंकों का कोड बताइए।`) : ""
        : pendingDeletion ? `Are you sure you want to delete ${pendingDeletion.name}? Say yes to delete, or no to keep it.`
          : pendingCampaignSend ? `Ready to send the campaign ${pendingCampaignSend.subject}. Say yes to send, or no to keep it as a draft.`
            : campaignOptions?.length ? `Which campaign should I prepare? ${campaignOptions.map((campaign) => campaign.subject).join(", ")}. Say its subject.`
              : pendingEventUpdate ? `Which event should I update? ${pendingEventUpdate.events.map((eventItem) => eventItem.name).join(", ")}. Say the event name.`
                  : publishOptions?.length ? publishError?.toLowerCase().includes("at least one ticket category") ? `“${publishOptions[0]!.name}” needs a ticket category before it can be published. Say “add ticket category” to continue.` : `Which event should I publish? ${publishOptions.map((eventItem) => eventItem.name).join(", ")}. Say the event name.`
                  : deleteOptions?.length ? `Which event should I delete? ${deleteOptions.map((eventItem) => eventItem.name).join(", ")}. Say the event name.`
                    : "";
  const canShowComposer = (!wizardReview && !publishOptions && !deleteOptions && !pendingDeletion && !pendingEventUpdate && !campaignOptions && !pendingCampaignSend && (!booking || booking.stage !== "payment"))
    || (isVoiceConversationActive && Boolean(currentVoiceTaskPrompt));
  const refreshOrganizationViews = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ["events"] }),
    queryClient.invalidateQueries({ queryKey: ["event"] }),
    queryClient.invalidateQueries({ queryKey: ["eventPreview"] }),
    queryClient.invalidateQueries({ queryKey: ["publicEvent"] }),
    queryClient.invalidateQueries({ queryKey: ["tickets"] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard", "stats"] }),
    queryClient.invalidateQueries({ queryKey: ["contacts"] }),
    queryClient.invalidateQueries({ queryKey: ["contact"] }),
    queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
    ...(user?.role === "admin" ? [queryClient.invalidateQueries({ queryKey: ["admin"] })] : []),
  ]);

  useEffect(() => {
    // Clear privileged in-progress wizards whenever auth identity or role changes.
    setEventDraft(null);
    setWizardReview(false);
    setWizardStep(0);
    setPublishOptions(null);
    setTicketTierWizard(null);
    setDeleteOptions(null);
    setPendingDeletion(null);
    setPendingEventUpdate(null);
    setCampaignOptions(null);
    setPendingCampaignSend(null);
    setLearningDraft(null);
  }, [user?.id, user?.role]);

  useEffect(() => {
    const capturePage = () => setPageContext(getAutomaticPageContext(location.pathname, user?.id ?? "guest"));
    const timer = window.setTimeout(capturePage, 200);
    return () => window.clearTimeout(timer);
  }, [location.pathname, user?.id]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading, open, booking, bookingError]);

  useEffect(() => {
    if (bookingCooldown <= 0) return;
    const timer = window.setTimeout(() => setBookingCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [bookingCooldown]);

  useEffect(() => {
    if (!open && voiceConversationActiveRef.current) stopVoiceConversation();
    else if (!open) speechRecognitionRef.current?.stop();
  }, [open]);

  useEffect(() => () => {
    if (voiceAutoSendTimeoutRef.current !== null) window.clearTimeout(voiceAutoSendTimeoutRef.current);
    if (voiceCountdownIntervalRef.current !== null) window.clearInterval(voiceCountdownIntervalRef.current);
    speechRecognitionRef.current?.stop();
    window.speechSynthesis?.cancel();
  }, []);

  const finishBooking = (confirmation: RegistrationConfirmationDto, slug: string) => {
    void refreshOrganizationViews();
    setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `You're registered for ${confirmation.event.name} (${confirmation.ticketCategoryName}${confirmation.quantity > 1 ? ` × ${confirmation.quantity}` : ""}). Confirmation: /event/${slug}/confirmation/${confirmation.registrationId}` }]);
    setBooking(null);
    setBookingError(null);
    setMessage("");
  };

  const openBookingCheckout = async (current: BookingWizard) => {
    if (!current.selectedEvent || !current.selectedTicket || !current.paymentOrder || !current.otp) return;
    await loadRazorpay();
    if (!window.Razorpay) throw new Error("Razorpay checkout is unavailable");
    const { orderId, amount, currency, keyId } = current.paymentOrder;
    new window.Razorpay({
      key: keyId,
      amount,
      currency,
      order_id: orderId,
      name: current.selectedEvent.event.name,
      description: `${current.selectedTicket.name} ticket × ${current.quantity}`,
      prefill: { name: current.answers.full_name, email: current.email, contact: current.answers.phone },
      handler: async (payment: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        setLoading(true);
        setBookingError(null);
        try {
          const { data } = await api.post<ApiResponse<{ registration: RegistrationConfirmationDto }>>(`/public/events/${current.selectedEvent!.event.slug}/register`, {
            ticketCategoryId: current.selectedTicket!.id,
            quantity: current.quantity,
            answers: current.answers,
            otp: current.otp,
            razorpayOrderId: payment.razorpay_order_id,
            razorpayPaymentId: payment.razorpay_payment_id,
            razorpaySignature: payment.razorpay_signature,
          });
          if (!data.success || !data.data?.registration) throw new Error(data.error || "Payment verification failed.");
          finishBooking(data.data.registration, current.selectedEvent!.event.slug);
        } catch (error) {
          setBookingError(getErrorMessage(error, "Payment verification failed. Please retry or contact the event organizer."));
        } finally {
          setLoading(false);
        }
      },
      modal: { ondismiss: () => { setLoading(false); setBookingError("Payment was not completed. You can retry securely with the same payment order."); } },
      theme: { color: "#4f46e5" },
    }).open();
  };

  const selectBookingEventBySlug = async (slug: string, fallbackQuery = "") => {
    setLoading(true);
    setBookingError(null);
    try {
      const { data } = await api.get<ApiResponse<PublicEventResponse<EventDto>>>(`/public/events/${slug}`);
      if (!data.success || !data.data) throw new Error(data.error || "Could not load this event.");
      if (!data.data.availability.isOpen) {
        setBookingError(data.data.availability.message);
        return false;
      }
      setBooking((current) => current ? {
        ...current,
        stage: "ticket",
        selectedEvent: data.data,
        selectedTicket: undefined,
        quantity: 1,
        answers: {},
        fieldIndex: 0,
        editingFieldFromReview: false,
        email: undefined,
        otp: undefined,
        idempotencyKey: undefined,
        paymentOrder: undefined,
      } : current);
      return true;
    } catch (error) {
      if (fallbackQuery) {
        await searchBookingEvents(fallbackQuery, { autoSelectSingleOpen: true });
      } else {
        setBookingError(getErrorMessage(error, "Could not load this event. Please choose another."));
      }
      return false;
    } finally {
      setLoading(false);
    }
  };

  const searchBookingEvents = async (
    query: string,
    options: { autoSelectSingleOpen?: boolean } = {}
  ) => {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length === 1) {
      setBookingError("Enter at least 2 characters so I can find the event.");
      return;
    }
    setLoading(true);
    setBookingError(null);
    try {
      const { data } = await api.get<ApiResponse<{ events: PublicEventSearchItemDto[] }>>("/public/events/search", {
        params: trimmedQuery ? { query: trimmedQuery } : undefined,
      });
      if (!data.success || !data.data) throw new Error(data.error || "Could not search events.");
      const events = data.data.events;
      const openEvents = events.filter((eventItem) => eventItem.availability.isOpen);

      setBooking((current) => current ? { ...current, stage: "eventChoice", query: trimmedQuery, results: events } : current);

      if (options.autoSelectSingleOpen && openEvents.length === 1) {
        await selectBookingEventBySlug(openEvents[0]!.slug);
        return;
      }

      if (!events.length) {
        setBookingError(
          trimmedQuery
            ? "I couldn’t find a published event with that name. Try another event name or category."
            : "There are no published events available for registration right now."
        );
      }
    } catch (error) {
      setBookingError(getErrorMessage(error, "Could not search published events. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const selectBookingEvent = async (result: PublicEventSearchItemDto) => {
    await selectBookingEventBySlug(result.slug);
  };

  const chooseBookingTicket = (ticket: TicketCategoryDto) => {
    if (!booking || !booking.selectedEvent || ticket.remainingSeats < 1) return;
    const paid = ticket.price > 0;
    const sortedFields = [...booking.selectedEvent.event.formFields].sort((a, b) => a.order - b.order);
    const nextStage: BookingStage = paid ? "quantity" : sortedFields.length > 0 ? "attendee" : "review";
    setBookingError(null);
    setMessage("");
    setBooking({
      ...booking,
      selectedTicket: ticket,
      quantity: 1,
      stage: nextStage,
      fieldIndex: 0,
      editingFieldFromReview: false,
      otp: undefined,
      idempotencyKey: undefined,
      paymentOrder: undefined,
    });
  };

  const startBookingWizard = async (requestText: string, previousAssistantMessage: string) => {
    setEventDraft(null);
    setWizardReview(false);
    setWizardStep(0);
    setTicketTierWizard(null);
    setPublishOptions(null);
    setDeleteOptions(null);
    setPendingDeletion(null);
    setPendingEventUpdate(null);
    setCampaignOptions(null);
    setPendingCampaignSend(null);
    setBookingError(null);

    const extractedQuery = extractBookingEventQuery(requestText);
    const historySlugs = extractEventSlugsFromText(previousAssistantMessage);

    setBooking({
      stage: "event",
      query: extractedQuery,
      results: [],
      quantity: 1,
      answers: {},
      fieldIndex: 0,
      editingFieldFromReview: false,
    });
    setMessages((items) => [
      ...items,
      {
        id: crypto.randomUUID(),
        role: "assistant",
        text: "Let’s complete your registration step by step here in chat. No organization account is needed.",
      },
    ]);

    if (!extractedQuery && historySlugs.length === 1) {
      const loaded = await selectBookingEventBySlug(historySlugs[0]!);
      if (loaded) return;
    }

    if (extractedQuery.length >= 2) {
      await searchBookingEvents(extractedQuery, { autoSelectSingleOpen: true });
      return;
    }

    await searchBookingEvents("", { autoSelectSingleOpen: false });
  };

  const goToBookingField = (targetIndex: number, fromReview = false) => {
    if (!booking?.selectedEvent) return;
    const sortedFields = [...booking.selectedEvent.event.formFields].sort((a, b) => a.order - b.order);
    const clampedIndex = Math.max(0, Math.min(targetIndex, sortedFields.length - 1));
    const targetField = sortedFields[clampedIndex];
    setBookingError(null);
    setBooking({
      ...booking,
      stage: "attendee",
      fieldIndex: clampedIndex,
      editingFieldFromReview: fromReview,
      otp: undefined,
      idempotencyKey: undefined,
      paymentOrder: undefined,
    });
    setMessage(targetField ? formatBookingAnswerForInput(booking.answers[targetField.id]) : "");
    window.setTimeout(() => inputRef.current?.focus(), 50);
  };

  const goBackBookingStep = () => {
    if (!booking) return;
    setBookingError(null);
    if (booking.stage === "attendee") {
      if (booking.editingFieldFromReview) {
        setMessage("");
        setBooking({ ...booking, stage: "review", editingFieldFromReview: false });
        return;
      }
      if (booking.fieldIndex > 0) {
        goToBookingField(booking.fieldIndex - 1, false);
        return;
      }
      setMessage("");
      setBooking({
        ...booking,
        stage: bookingPaid ? "quantity" : "ticket",
      });
      return;
    }
    if (booking.stage === "quantity") {
      setMessage("");
      setBooking({ ...booking, stage: "ticket" });
      return;
    }
    if (booking.stage === "ticket") {
      setMessage("");
      setBooking({ ...booking, stage: "eventChoice" });
      return;
    }
    if (booking.stage === "otp" || booking.stage === "payment") {
      setMessage("");
      setBooking({ ...booking, stage: "review", otp: undefined });
    }
  };

  const submitBookingReview = async () => {
    if (!booking?.selectedEvent || !booking.selectedTicket || loading) return;
    setLoading(true);
    setBookingError(null);
    try {
      const { data } = await api.post<ApiResponse<OtpIssuedResponse>>(
        `/public/events/${booking.selectedEvent.event.slug}/send-otp`,
        {
          ticketCategoryId: booking.selectedTicket.id,
          quantity: booking.quantity,
          answers: booking.answers,
        }
      );
      if (!data.success || !data.data) throw new Error(data.error || "Could not send the verification code.");
      const targetEmail = data.data.email || String(booking.answers.email ?? "");
      setMessage("");
      setBooking({
        ...booking,
        stage: "otp",
        editingFieldFromReview: false,
        email: targetEmail,
        otp: undefined,
        idempotencyKey: undefined,
        paymentOrder: undefined,
      });
      setBookingCooldown(data.data.resendCooldownSeconds || 60);
      setMessages((items) => [
        ...items,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: `I sent a 6-digit verification code to ${targetEmail}. Enter it below${booking.selectedTicket!.price > 0 ? " to continue to secure Razorpay checkout" : " to confirm your free ticket"}.`,
        },
      ]);
      window.setTimeout(() => inputRef.current?.focus(), 50);
    } catch (error) {
      setBookingError(getErrorMessage(error, "Could not send the verification code. Review your email/details and try again."));
    } finally {
      setLoading(false);
    }
  };

  const cancelBooking = () => {
    setBooking(null);
    setBookingError(null);
    setMessage("");
    setMessages((items) => [
      ...items,
      { id: crypto.randomUUID(), role: "assistant", text: "Okay, I cancelled the ticket registration. Let me know whenever you want to register!" },
    ]);
  };

  const resendBookingOtp = async () => {
    if (!booking?.selectedEvent || !booking.selectedTicket || !booking.email || bookingCooldown > 0) return;
    setLoading(true);
    setBookingError(null);
    try {
      const { data } = await api.post<ApiResponse<OtpIssuedResponse>>(`/public/events/${booking.selectedEvent.event.slug}/send-otp`, {
        ticketCategoryId: booking.selectedTicket.id,
        quantity: booking.quantity,
        answers: booking.answers,
      });
      if (!data.success || !data.data) throw new Error(data.error || "Could not resend the verification code.");
      setBookingCooldown(data.data.resendCooldownSeconds || 60);
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `A new verification code was sent to ${data.data!.email || booking.email}.` }]);
    } catch (error) {
      setBookingError(getErrorMessage(error, "Could not resend the verification code."));
    } finally {
      setLoading(false);
    }
  };

  const advanceBooking = async (rawValue: string) => {
    if (!booking) return;
    const enteredText = rawValue.trim();
    setBookingError(null);
    if (booking.stage === "event") {
      await searchBookingEvents(enteredText, { autoSelectSingleOpen: true });
      return;
    }
    if (booking.stage === "eventChoice") {
      if (!booking.results.length) {
        await searchBookingEvents(enteredText, { autoSelectSingleOpen: true });
        return;
      }
      const matchedEvents = booking.results.filter((result) => enteredText.toLowerCase().includes(result.name.toLowerCase()));
      if (matchedEvents.length === 1) await selectBookingEvent(matchedEvents[0]!);
      else await searchBookingEvents(enteredText, { autoSelectSingleOpen: true });
      return;
    }
    if (booking.stage === "ticket") {
      const availableTickets = booking.selectedEvent?.tickets ?? [];
      const matchedTickets = availableTickets.filter((ticket) => enteredText.toLowerCase().includes(ticket.name.toLowerCase()));
      if (matchedTickets.length === 1) chooseBookingTicket(matchedTickets[0]!);
      else setBookingError("I couldn’t match that to one ticket category. Choose one of the cards above or type its exact name.");
      return;
    }
    if (booking.stage === "quantity") {
      const maxAllowedQuantity = Math.min(10, booking.selectedTicket?.remainingSeats ?? 0);
      const requestedQuantity = parseSpokenInteger(enteredText);
      if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > maxAllowedQuantity) {
        setBookingError(`Enter a whole number from 1 to ${maxAllowedQuantity}.`);
        return;
      }
      const nextStage: BookingStage = bookingFields.length > 0 ? "attendee" : "review";
      setBooking({ ...booking, quantity: requestedQuantity, stage: nextStage, fieldIndex: 0, editingFieldFromReview: false });
      return;
    }
    if (booking.stage === "attendee" && currentBookingField) {
      const registrationField = currentBookingField;
      const skipped = /^skip$/i.test(enteredText);
      if (!enteredText && registrationField.required) {
        setBookingError(`${registrationField.label} is required.`);
        return;
      }
      if (skipped && registrationField.required) {
        setBookingError(`${registrationField.label} is required.`);
        return;
      }
      let answerValue: unknown = skipped ? "" : enteredText;
      if (registrationField.type === "checkbox") answerValue = skipped ? [] : enteredText.split(",").map((part) => part.trim()).filter(Boolean);
      if (registrationField.type === "number" && !skipped) answerValue = Number(enteredText);
      const answerValidation = buildDynamicRegistrationSchema([registrationField]).safeParse({ [registrationField.id]: answerValue });
      if (!answerValidation.success) {
        setBookingError(answerValidation.error.issues[0]?.message || `Please check ${registrationField.label}.`);
        return;
      }
      const answers = { ...booking.answers, ...answerValidation.data };
      const nextIndex = booking.fieldIndex + 1;
      if (booking.editingFieldFromReview || nextIndex >= bookingFields.length) {
        setBooking({
          ...booking,
          answers,
          fieldIndex: Math.max(0, bookingFields.length - 1),
          stage: "review",
          editingFieldFromReview: false,
          otp: undefined,
          idempotencyKey: undefined,
          paymentOrder: undefined,
        });
        return;
      }
      setBooking({ ...booking, answers, fieldIndex: nextIndex, editingFieldFromReview: false });
      return;
    }
    if (booking.stage === "review") {
      if (/\b(?:submit|confirm|send|proceed|yes|haan|han|ok)\b/i.test(enteredText)) {
        await submitBookingReview();
      } else if (/\b(?:edit|change|modify|back|update)\b/i.test(enteredText)) {
        goToBookingField(0, false);
      } else {
        setBookingError("Click “Submit” to send your verification OTP, or click “Edit details” to make changes.");
      }
      return;
    }
    if (booking.stage === "otp") {
      if (!/^\d{6}$/.test(enteredText)) {
        setBookingError("Enter the 6-digit code sent to your email.");
        return;
      }
      if (!booking.selectedEvent || !booking.selectedTicket) return;
      setLoading(true);
      try {
        const slug = booking.selectedEvent.event.slug;
        if (booking.selectedTicket.price <= 0) {
          const { data } = await api.post<ApiResponse<{ registration: RegistrationConfirmationDto }>>(`/public/events/${slug}/register`, {
            ticketCategoryId: booking.selectedTicket.id,
            quantity: 1,
            answers: booking.answers,
            otp: enteredText,
          });
          if (!data.success || !data.data?.registration) throw new Error(data.error || "Could not confirm the registration.");
          finishBooking(data.data.registration, slug);
          return;
        }
        const paymentIdempotencyKey = booking.idempotencyKey || crypto.randomUUID();
        const bookingWithOtp = { ...booking, otp: enteredText, idempotencyKey: paymentIdempotencyKey };
        setBooking(bookingWithOtp);
        const { data: orderResponse } = await api.post<ApiResponse<{ orderId: string; amount: number; currency: string; keyId: string }>>(`/public/events/${slug}/payment-order`, {
          ticketCategoryId: booking.selectedTicket.id,
          quantity: booking.quantity,
          answers: booking.answers,
          otp: enteredText,
          idempotencyKey: paymentIdempotencyKey,
        });
        if (!orderResponse.success || !orderResponse.data) throw new Error(orderResponse.error || "Could not start payment.");
        const bookingWithPaymentOrder = { ...bookingWithOtp, stage: "payment" as const, paymentOrder: orderResponse.data };
        setBooking(bookingWithPaymentOrder);
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Your ticket total is ready. Complete the secure Razorpay payment window to confirm the booking." }]);
        await openBookingCheckout(bookingWithPaymentOrder);
      } catch (error) {
        setBookingError(getErrorMessage(error, "Could not verify your code or start payment. Please try again."));
      } finally {
        setLoading(false);
      }
    }
  };

  const retryBookingPayment = async () => {
    if (!booking?.paymentOrder) return;
    setLoading(true);
    setBookingError(null);
    try { await openBookingCheckout(booking); }
    catch (error) { setBookingError(getErrorMessage(error, "Could not open Razorpay checkout.")); }
    finally { setLoading(false); }
  };

  const publishEventByName = async (eventToPublish: EventListItemDto) => {
    setLoading(true);
    setPublishError(null);
    try {
      const { data } = await api.patch<ApiResponse<{ event: EventDto }>>(`/events/${eventToPublish.id}/status`, { action: "publish" });
      if (!data.success || !data.data?.event) throw new Error(data.error || "Could not publish the event.");
      const publishedEvent = data.data.event;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["event", publishedEvent.id] }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", publishedEvent.id] }),
        queryClient.invalidateQueries({ queryKey: ["publicEvent", publishedEvent.slug] }),
        queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY }),
      ]);
      setPublishOptions(null);
      setPublishError(null);
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `“${publishedEvent.name}” is published. View its public page: /event/${publishedEvent.slug}` }]);
    } catch (error) {
      setPublishOptions([eventToPublish]);
      setPublishError(getErrorMessage(error, "Could not publish the event. Check its ticket setup and try again."));
    } finally {
      setLoading(false);
    }
  };

  const findDraftsToPublish = async (requestText: string) => {
    if (!user) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Sign in to your organization account to publish an event. You can still search and book public tickets as a guest: /login" }]);
      return;
    }
    setLoading(true);
    setPublishError(null);
    try {
      const { data } = await api.get<ApiResponse<EventsListResponse>>("/events", { params: { page: 1, limit: 50, status: "all" } });
      if (!data.success || !data.data) throw new Error(data.error || "Could not load your events.");
      const organizationEvents = data.data.events;
      const normalizedRequest = requestText.toLocaleLowerCase("en-IN");
      const namedEventMatches = organizationEvents.filter((eventItem) => normalizedRequest.includes(eventItem.name.toLocaleLowerCase("en-IN")));
      if (namedEventMatches.length) {
        const selectedEvent = namedEventMatches.sort((first, second) => second.name.length - first.name.length)[0]!;
        if (selectedEvent.status === "published") {
          setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `“${selectedEvent.name}” is already published: /event/${selectedEvent.slug}` }]);
          return;
        }
        if (selectedEvent.status === "cancelled") {
          setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `“${selectedEvent.name}” is cancelled, so it can’t be published. Change its status first, then ask me again.` }]);
          return;
        }
        await publishEventByName(selectedEvent);
        return;
      }

      const requestedTarget = getPublishTargetPhrase(requestText);
      if (requestedTarget) {
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `I couldn’t find an event named “${requestedTarget}” in your organization. Please say the event’s exact name.` }]);
        return;
      }
      const recentDraftId = [...messages].reverse().find((chatMessage) => chatMessage.role === "assistant" && /\/dashboard\/events\/[a-f0-9]{24}\/wizard/i.test(chatMessage.text))?.text.match(/\/dashboard\/events\/([a-f0-9]{24})\/wizard/i)?.[1];
      const eventFromRecentReply = recentDraftId ? organizationEvents.find((event) => event.id === recentDraftId) : undefined;
      if (eventFromRecentReply) {
        if (eventFromRecentReply.status === "published") {
          setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `“${eventFromRecentReply.name}” is already published: /event/${eventFromRecentReply.slug}` }]);
          return;
        }
        await publishEventByName(eventFromRecentReply);
        return;
      }
      const draftEvents = organizationEvents.filter((organizationEvent) => organizationEvent.status === "draft" || organizationEvent.status === "unpublished");
      if (draftEvents.length === 0) {
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "I couldn’t find a draft event to publish. Create a draft or open an existing one from your dashboard." }]);
      } else if (draftEvents.length === 1) {
        await publishEventByName(draftEvents[0]!);
      } else {
        setPublishOptions(draftEvents);
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Which event would you like to publish? Choose it by name below." }]);
      }
    } catch (error) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", error: true, text: getErrorMessage(error, "Could not load your draft events. Please try again.") }]);
    } finally {
      setLoading(false);
    }
  };

  const advanceTicketTier = async (rawValue: string) => {
    if (!ticketTierWizard) return;
    const enteredValue = rawValue.trim();
    setTicketTierError(null);

    if (ticketTierWizard.step === 0) {
      if (enteredValue.length < 2 || enteredValue.length > 80) {
        setTicketTierError("Enter a ticket name between 2 and 80 characters.");
        return;
      }
      setTicketTierWizard({ ...ticketTierWizard, name: enteredValue, step: 1 });
      return;
    }

    if (ticketTierWizard.step === 1) {
      const seatCount = parseSpokenInteger(enteredValue);
      if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > 100000) {
        setTicketTierError("Enter a whole seat count from 1 to 100,000.");
        return;
      }
      setTicketTierWizard({ ...ticketTierWizard, quantity: String(seatCount), step: 2 });
      return;
    }

    const amountInRupees = Number(enteredValue.replace(/[₹,\s]/g, ""));
    if (!Number.isFinite(amountInRupees) || amountInRupees < 0 || amountInRupees > 10000000) {
      setTicketTierError("Enter a price from ₹0 to ₹10,000,000. Enter 0 for a free ticket.");
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post<ApiResponse<{ ticket: TicketCategoryDto }>>(`/events/${ticketTierWizard.event.id}/tickets`, {
        name: ticketTierWizard.name,
        description: "",
        quantity: Number(ticketTierWizard.quantity),
        price: amountInRupees,
      });
      if (!data.success || !data.data?.ticket) throw new Error(data.error || "Could not add the ticket category.");
      const selectedEvent = ticketTierWizard.event;
      setTicketTierWizard(null);
      setTicketTierError(null);
      setPublishError(null);
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `Added the “${data.data!.ticket.name}” ticket category to “${selectedEvent.name}”. I’ll publish the event now.` }]);
      await publishEventByName(selectedEvent);
    } catch (error) {
      setTicketTierError(getErrorMessage(error, "Could not add this ticket category. Please check the details and try again."));
    } finally {
      setLoading(false);
    }
  };

  const deleteSelectedEvent = async (eventToDelete: EventListItemDto) => {
    setLoading(true);
    setDeleteError(null);
    try {
      const { data } = await api.delete<ApiResponse<{ message: string }>>(`/events/${eventToDelete.id}`);
      if (!data.success) throw new Error(data.error || "Could not delete the event.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["event", eventToDelete.id] }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", eventToDelete.id] }),
        queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY }),
      ]);
      setPendingDeletion(null);
      setDeleteOptions(null);
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `Deleted “${eventToDelete.name}”, including its ticket categories and registrations.` }]);
    } catch (error) {
      setDeleteError(getErrorMessage(error, "Could not delete the event. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const cancelDeletion = () => {
    setPendingDeletion(null);
    setDeleteOptions(null);
    setDeleteError(null);
    setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Okay, the event was kept." }]);
  };

  const findEventsForDeletion = async (requestText: string) => {
    if (!user) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Sign in to your organization account to delete an event. Guests can still find events and book tickets: /login" }]);
      return;
    }
    setLoading(true);
    setDeleteError(null);
    try {
      const { data } = await api.get<ApiResponse<EventsListResponse>>("/events", { params: { page: 1, limit: 50, status: "all" } });
      if (!data.success || !data.data) throw new Error(data.error || "Could not load your events.");
      const organizationEvents = data.data.events;
      if (organizationEvents.length === 0) {
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "There are no events in your organization to delete." }]);
        return;
      }
      const recentEventId = [...messages].reverse().find((chatMessage) => chatMessage.role === "assistant" && /\/dashboard\/events\/[a-f0-9]{24}\/wizard/i.test(chatMessage.text))?.text.match(/\/dashboard\/events\/([a-f0-9]{24})\/wizard/i)?.[1];
      const recentEvent = recentEventId ? organizationEvents.find((organizationEvent) => organizationEvent.id === recentEventId) : undefined;
      const requestedName = getRequestedEventName(requestText).toLowerCase();
      const matchingEvents = requestedName
        ? organizationEvents.filter((organizationEvent) => organizationEvent.name.toLowerCase().includes(requestedName))
        : recentEvent ? [recentEvent] : organizationEvents;
      if (matchingEvents.length === 1) {
        setPendingDeletion(matchingEvents[0]!);
        return;
      }
      const eventsToChooseFrom = matchingEvents.length > 0 ? matchingEvents : organizationEvents;
      setDeleteOptions(eventsToChooseFrom);
      const prompt = matchingEvents.length
        ? "Choose the event you want to delete. I’ll ask you to confirm before deleting it."
        : `I couldn’t find an exact match for “${requestedName}”. Choose an event by name below.`;
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: prompt }]);
    } catch (error) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", error: true, text: getErrorMessage(error, "Could not load your events. Please try again.") }]);
    } finally {
      setLoading(false);
    }
  };

  const findEventToUpdate = async (requestText: string, update: { field: EventUpdateField; value: string }) => {
    if (!user) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Please sign in to your organization account before changing an event: /login" }]);
      return;
    }
    setLoading(true);
    setEventUpdateError(null);
    try {
      const { data } = await api.get<ApiResponse<EventsListResponse>>("/events", { params: { page: 1, limit: 100, status: "all" } });
      if (!data.success || !data.data) throw new Error(data.error || "Could not load your events.");
      const requestWords = new Set(requestText.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
      const scoredEvents = data.data.events.map((eventItem) => {
        const eventWords = eventItem.name.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
        return { event: eventItem, score: eventWords.filter((word) => requestWords.has(word)).length };
      }).filter((item) => item.score > 0).sort((first, second) => second.score - first.score);
      if (!scoredEvents.length) {
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "I couldn’t match that to one of your events. Please include the event’s current name." }]);
        return;
      }
      const topScore = scoredEvents[0]!.score;
      const matchingEvents = scoredEvents.filter((item) => item.score === topScore).map((item) => item.event);
      if (matchingEvents.length > 1) {
        setPendingEventUpdate({ events: matchingEvents, ...update, requestText });
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `I found multiple matching events. Choose which event should have its ${update.field === "name" ? "name" : update.field} changed to “${update.value}”.` }]);
        return;
      }
      await applyEventUpdate(matchingEvents[0]!, update.field, update.value, requestText);
    } catch (error) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", error: true, text: getErrorMessage(error, "Could not find your event. Please try again.") }]);
    } finally {
      setLoading(false);
    }
  };

  const applyEventUpdate = async (eventToUpdate: EventListItemDto, field: EventUpdateField, value: string, requestText: string) => {
    setLoading(true);
    setEventUpdateError(null);
    try {
      const { data } = await api.patch<ApiResponse<{ event: EventDto }>>(`/events/${eventToUpdate.id}`, { [field]: value });
      if (!data.success || !data.data?.event) throw new Error(data.error || "Could not update the event.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["event", eventToUpdate.id] }),
        queryClient.invalidateQueries({ queryKey: ["eventPreview", eventToUpdate.id] }),
        queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY }),
      ]);
      setPendingEventUpdate(null);
      const fieldLabel = field === "startTime" ? "start time" : field === "endTime" ? "end time" : field;
      const reply = getLocalizedInventoryText(requestText, `Updated “${data.data.event.name}”: ${fieldLabel} is now “${value}”.`, `“${data.data.event.name}” update ho gaya: ${fieldLabel} ab “${value}” hai.`, `“${data.data.event.name}” अपडेट हो गया: ${fieldLabel} अब “${value}” है।`);
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: reply }]);
    } catch (error) {
      const updateError = getErrorMessage(error, "Could not update the event. Check the value and try again.");
      setEventUpdateError(updateError);
      if (!pendingEventUpdate) setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", error: true, text: updateError }]);
    } finally {
      setLoading(false);
    }
  };

  const findCampaignsToSend = async () => {
    if (!user) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Sign in to your organization account to manage email campaigns. Guests can still discover events and book tickets: /login" }]);
      return;
    }
    setLoading(true);
    setCampaignSendError(null);
    try {
      const { data } = await api.get<ApiResponse<CampaignsListResponse>>("/campaigns");
      if (!data.success || !data.data) throw new Error(data.error || "Could not load your campaigns.");
      const draftCampaigns = data.data.campaigns.filter((campaign) => campaign.status === "draft");
      if (!draftCampaigns.length) {
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "You don’t have a campaign draft ready to send. Create one first from Email Campaigns." }]);
      } else if (draftCampaigns.length === 1) {
        setPendingCampaignSend(draftCampaigns[0]!);
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Review the campaign and confirm before I send it." }]);
      } else {
        setCampaignOptions(draftCampaigns);
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Which campaign do you want to send? I’ll ask you to confirm before sending." }]);
      }
    } catch (error) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", error: true, text: getErrorMessage(error, "Could not load your campaign drafts.") }]);
    } finally {
      setLoading(false);
    }
  };

  const chooseCampaignToSend = (campaign: CampaignDto) => {
    setCampaignOptions(null);
    setPendingCampaignSend(campaign);
    setCampaignSendError(null);
  };

  const answerTicketInventoryQuestion = async (requestText: string) => {
    if (!user) {
      const signInMessage = getLocalizedInventoryText(requestText,
        "Sign in to your organization account to view organizer ticket counts. Guests can still browse public events and book tickets: /login",
        "Organizer ke ticket counts dekhne ke liye apne organization account mein sign in karein. Guests public events dekh aur tickets book kar sakte hain: /login",
        "आयोजक के टिकट आँकड़े देखने के लिए अपने संगठन खाते में साइन इन करें। अतिथि सार्वजनिक इवेंट देख और टिकट बुक कर सकते हैं: /login");
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: signInMessage }]);
      return;
    }
    setLoading(true);
    try {
      const { data: eventResponse } = await api.get<ApiResponse<EventsListResponse>>("/events", { params: { page: 1, limit: 50, status: "all" } });
      if (!eventResponse.success || !eventResponse.data) throw new Error(eventResponse.error || "Could not load your events.");
      const normalizedRequest = requestText.toLocaleLowerCase("en-IN")
        .replace(/वीआईपी/g, "vip").replace(/सामान्य/g, "general").replace(/टिकट/g, "ticket")
        .replace(/सीट(?:ें|ों)?/g, "seat").replace(/(?:इवेंट|कार्यक्रम)/g, "event")
        .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
      const ignoredWords = new Set(["how", "many", "total", "number", "seats", "seat", "tickets", "ticket", "capacity", "available", "claimed", "left", "count", "show", "tell", "please", "kitne", "kitni", "kitna", "bache", "bachi", "hai", "hain", "mein", "me", "ke", "ki", "ka", "the", "for", "in", "of", "event", "events", "my", "mere", "meri", "mujhe", "abhi", "apne", "paas", "pass", "aaj", "today", "se", "aur", "कितने", "कितनी", "कितना", "कुल", "उपलब्ध", "बाकी", "बचे", "बची", "हैं", "है", "में", "के", "की", "का", "कितने", "कितनी", "इवेंट", "कार्यक्रम"]);
      const requestWords = new Set((normalizedRequest.match(/[\p{L}\p{N}]{2,}/gu) ?? []).filter((word) => word.length > 2 && !ignoredWords.has(word)));
      const scoredEvents = eventResponse.data.events.map((eventItem) => {
        const eventWords = eventItem.name.toLocaleLowerCase("en-IN").match(/[\p{L}\p{N}]{2,}/gu)?.filter((word) => word.length > 2) ?? [];
        const overlap = eventWords.filter((word) => requestWords.has(word)).length;
        return { event: eventItem, overlap };
      }).filter((item) => item.overlap > 0).sort((first, second) => second.overlap - first.overlap);

      if (!scoredEvents.length) {
        const ownedEvents = eventResponse.data.events.slice(0, 8).map((eventItem) => eventItem.name);
        const answer = ownedEvents.length
          ? getLocalizedInventoryText(requestText, `Which event should I check? Your events include: ${ownedEvents.join(", ")}.`, `Kaunse event ke seats dekhne hain? Aapke events: ${ownedEvents.join(", ")}.`, `किस इवेंट के टिकट देखने हैं? आपके इवेंट: ${ownedEvents.join(", ")}।`)
          : getLocalizedInventoryText(requestText, "No events were found in your organization.", "Aapke organization mein abhi koi event nahi mila.", "आपके संगठन में अभी कोई इवेंट नहीं मिला।");
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: answer }]);
        return;
      }
      const topScore = scoredEvents[0]!.overlap;
      const matchingEvents = scoredEvents.filter((item) => item.overlap === topScore);
      if (matchingEvents.length > 1) {
        const eventNames = matchingEvents.map((item) => item.event.name).join(", ");
        const answer = getLocalizedInventoryText(requestText, `Which event do you mean? Matches: ${eventNames}.`, `Kaunsa event? Match hue: ${eventNames}.`, `आप किस इवेंट की बात कर रहे हैं? ये इवेंट मिले: ${eventNames}।`);
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: answer }]);
        return;
      }

      const selectedEvent = matchingEvents[0]!.event;
      const { data: ticketResponse } = await api.get<ApiResponse<{ tickets: TicketCategoryDto[] }>>(`/events/${selectedEvent.id}/tickets`);
      if (!ticketResponse.success || !ticketResponse.data) throw new Error(ticketResponse.error || "Could not load ticket categories.");
      const eventWords = selectedEvent.name.toLocaleLowerCase("en-IN").match(/[\p{L}\p{N}]{2,}/gu)?.filter((word) => word.length > 2) ?? [];
      const requestedTicketWords = [...requestWords].filter((word) => !eventWords.includes(word));
      const matchingTickets = ticketResponse.data.tickets.filter((ticket) => {
        const ticketWords = ticket.name.toLocaleLowerCase("en-IN").match(/[\p{L}\p{N}]{2,}/gu)?.filter((word) => word.length > 2) ?? [];
        return ticketWords.some((word) => requestedTicketWords.includes(word));
      });
      const ticketCategories = requestedTicketWords.length ? matchingTickets : ticketResponse.data.tickets;
      if (!ticketCategories.length) {
        const requestedCategory = requestedTicketWords.join(" ");
        const answer = requestedTicketWords.length
          ? getLocalizedInventoryText(requestText, `I couldn't find a “${requestedCategory}” ticket category for “${selectedEvent.name}”.`, `“${selectedEvent.name}” mein “${requestedCategory}” ticket category nahi mili.`, `“${selectedEvent.name}” में “${requestedCategory}” टिकट श्रेणी नहीं मिली।`)
          : getLocalizedInventoryText(requestText, `There are no ticket categories for “${selectedEvent.name}” yet.`, `“${selectedEvent.name}” ke liye abhi koi ticket category nahi hai.`, `“${selectedEvent.name}” के लिए अभी कोई टिकट श्रेणी नहीं है।`);
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: answer }]);
        return;
      }
      const ticketSummary = ticketCategories.map((ticket) => getLocalizedInventoryText(requestText,
        `${ticket.name}: ${ticket.quantity} total, ${ticket.registeredCount} booked, ${ticket.remainingSeats} left${ticket.price > 0 ? ` (₹${ticket.price.toLocaleString("en-IN")})` : " (free)"}`,
        `${ticket.name}: ${ticket.quantity} total, ${ticket.registeredCount} book ho chuki, ${ticket.remainingSeats} baaki${ticket.price > 0 ? ` (₹${ticket.price.toLocaleString("en-IN")})` : " (free)"}`,
        `${ticket.name}: कुल ${ticket.quantity}, ${ticket.registeredCount} बुक, ${ticket.remainingSeats} बाकी${ticket.price > 0 ? ` (₹${ticket.price.toLocaleString("en-IN")})` : " (मुफ़्त)"}`)).join("\n");
      const answer = getLocalizedInventoryText(requestText, `Ticket counts for “${selectedEvent.name}”:\n${ticketSummary}`, `“${selectedEvent.name}” ke ticket counts:\n${ticketSummary}`, `“${selectedEvent.name}” के टिकट आँकड़े:\n${ticketSummary}`);
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: answer }]);
    } catch (error) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", error: true, text: getErrorMessage(error, "Could not load ticket counts for your event.") }]);
    } finally {
      setLoading(false);
    }
  };

  const sendSelectedCampaign = async (campaign: CampaignDto) => {
    setLoading(true);
    setCampaignSendError(null);
    try {
      const { data } = await api.post<ApiResponse<{ campaign: CampaignDto }>>(`/campaigns/${campaign.id}/send`);
      if (!data.success || !data.data?.campaign) throw new Error(data.error || "Campaign could not be sent.");
      await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      setCampaignOptions(null);
      setPendingCampaignSend(null);
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `“${data.data!.campaign.subject}” was sent to ${data.data!.campaign.sentCount} opted-in contacts.` }]);
    } catch (error) {
      setCampaignSendError(getErrorMessage(error, "Campaign could not be sent. Check the opted-in audience and sender configuration."));
    } finally {
      setLoading(false);
    }
  };

  const cancelCampaignSend = () => {
    setCampaignOptions(null);
    setPendingCampaignSend(null);
    setCampaignSendError(null);
    setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Okay, the campaign was not sent." }]);
  };

  const speakAnswer = async (answerText: string, messageId: string) => {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      setSpeechNotice("Spoken answers are not supported in this browser.");
      return;
    }
    const speechSequence = ++voiceSpeechSequenceRef.current;
    window.speechSynthesis.cancel();
    setSpeakingMessageId(messageId);
    const chunks = await getSpeechChunks(answerText);
    if (speechSequence !== voiceSpeechSequenceRef.current) return;
    const availableVoices = window.speechSynthesis.getVoices();
    const findVoice = (language: SpeechChunk["language"]) => {
      const preferredLocales = language === "hi-IN" ? ["hi-in"] : ["en-in", "en-gb", "en-us"];
      for (const locale of preferredLocales) {
        const matchingVoices = availableVoices.filter((voice) => voice.lang.toLowerCase() === locale);
        const naturalVoice = matchingVoices.find((voice) => /natural|neural|google|microsoft/i.test(voice.name));
        if (naturalVoice || matchingVoices[0]) return naturalVoice || matchingVoices[0];
      }
      return availableVoices.find((voice) => voice.lang.toLowerCase().startsWith(language.slice(0, 2).toLowerCase()));
    };
    const speakChunk = (chunkIndex: number) => {
      if (speechSequence !== voiceSpeechSequenceRef.current) return;
      const chunk = chunks[chunkIndex];
      if (!chunk) {
        setSpeakingMessageId(null);
        if (voiceConversationActiveRef.current) window.setTimeout(() => startVoiceListening(), 300);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunk.text);
      utterance.lang = chunk.language;
      utterance.voice = findVoice(chunk.language) ?? null;
      utterance.rate = chunk.language === "hi-IN" ? 0.92 : 0.97;
      utterance.pitch = 1;
      utterance.onend = () => speakChunk(chunkIndex + 1);
      utterance.onerror = () => speakChunk(chunkIndex + 1);
      window.speechSynthesis.speak(utterance);
    };
    speakChunk(0);
  };

  useEffect(() => {
    if (!voiceConversationActiveRef.current || loading) return;
    const lastMessage = messages[messages.length - 1];
    if (voiceAutoSpeakNextRef.current) {
      const taskPrompt = currentVoiceTaskPrompt || "";
      const nextPrompt = lastMessage?.role === "assistant" && lastMessage.error
        ? [lastMessage.text, taskPrompt].filter(Boolean).join(" ")
        : taskPrompt || (lastMessage?.role === "assistant" ? lastMessage.text : "");
      if (!nextPrompt) return;
      voiceAutoSpeakNextRef.current = false;
      if (currentVoiceTaskPrompt) lastVoicePromptRef.current = currentVoiceTaskPrompt;
      speakAnswer(nextPrompt, lastMessage?.id ?? `voice-task-${Date.now()}`);
      return;
    }
    if (lastMessage?.role === "user" && currentVoiceTaskPrompt && currentVoiceTaskPrompt !== lastVoicePromptRef.current) {
      lastVoicePromptRef.current = currentVoiceTaskPrompt;
      speakAnswer(currentVoiceTaskPrompt, `voice-task-${Date.now()}`);
    }
  }, [messages, currentVoiceTaskPrompt, loading]);

  const startLearningFromMessage = (messageIndex: number, answerText: string) => {
    const questionMessage = messages.slice(0, messageIndex).reverse().find((item) => item.role === "user");
    if (!questionMessage) return;
    setLearningDraft({ question: questionMessage.text, answer: answerText, pagePath: location.pathname });
    setLearningError("");
  };

  const saveLearningNote = async () => {
    if (!learningDraft) return;
    setLoading(true);
    setLearningError("");
    try {
      const { data } = await api.post<ApiResponse<{ entry: { question: string } }>>("/chatbot/knowledge", learningDraft);
      if (!data.success || !data.data?.entry) throw new Error(data.error || "Could not save this learning note.");
      await queryClient.invalidateQueries({ queryKey: ["chatbot-knowledge"] });
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Saved for your organization. I’ll use this approved answer when a similar question comes up." }]);
      setLearningDraft(null);
    } catch (error) {
      setLearningError(getErrorMessage(error, "Could not save this learning note."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!inputRef.current) return;
    inputRef.current.style.height = "47px";
    inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 180)}px`;
  }, [message]);

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();
    const shouldSpeakThisReply = autoVoiceSubmitRef.current;
    autoVoiceSubmitRef.current = false;
    if (!shouldSpeakThisReply) voiceAutoSpeakNextRef.current = false;
    if (voiceAutoSendTimeoutRef.current !== null) window.clearTimeout(voiceAutoSendTimeoutRef.current);
    if (voiceCountdownIntervalRef.current !== null) window.clearInterval(voiceCountdownIntervalRef.current);
    voiceAutoSendTimeoutRef.current = null;
    voiceCountdownIntervalRef.current = null;
    setVoiceSendCountdown(0);
    const text = message.trim();
    if (!text || loading) return;
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", text };
    const conversation = [...messages, userMessage];
    setMessages(conversation);
    setMessage("");
    setSpeechNotice("");

    if (pendingDeletion) {
      if (isAffirmativeReply(text)) await deleteSelectedEvent(pendingDeletion);
      else if (isNegativeReply(text)) cancelDeletion();
      else setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `Say yes to delete “${pendingDeletion.name}”, or no to keep it.` }]);
      return;
    }
    if (pendingCampaignSend) {
      if (isAffirmativeReply(text)) await sendSelectedCampaign(pendingCampaignSend);
      else if (isNegativeReply(text)) cancelCampaignSend();
      else setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `Say yes to send “${pendingCampaignSend.subject}”, or no to keep it as a draft.` }]);
      return;
    }
    if (campaignOptions?.length) {
      const matchingCampaigns = campaignOptions.filter((campaign) => text.toLowerCase().includes(campaign.subject.toLowerCase()));
      if (matchingCampaigns.length === 1) chooseCampaignToSend(matchingCampaigns[0]!);
      else setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Please say the campaign subject you want to send." }]);
      return;
    }
    if (pendingEventUpdate) {
      const matchingEvents = pendingEventUpdate.events.filter((eventItem) => text.toLowerCase().includes(eventItem.name.toLowerCase()));
      if (matchingEvents.length === 1) await applyEventUpdate(matchingEvents[0]!, pendingEventUpdate.field, pendingEventUpdate.value, pendingEventUpdate.requestText);
      else setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Please say the exact event name from the choices." }]);
      return;
    }
    if (publishOptions?.length) {
      if (publishError?.toLowerCase().includes("at least one ticket category") && isAddTicketCategoryRequest(text)) {
        const eventToUpdate = publishOptions[0]!;
        setTicketTierWizard({ event: eventToUpdate, step: 0, name: "", quantity: "", price: "" });
        setTicketTierError(null);
        setPublishOptions(null);
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `Okay, let’s add a ticket category to “${eventToUpdate.name}”. I’ll ask one detail at a time.` }]);
        return;
      }
      const matchingEvents = publishOptions.filter((eventItem) => text.toLowerCase().includes(eventItem.name.toLowerCase()));
      if (matchingEvents.length === 1) await publishEventByName(matchingEvents[0]!);
      else setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Please say the exact event name you want to publish." }]);
      return;
    }
    if (deleteOptions?.length) {
      const matchingEvents = deleteOptions.filter((eventItem) => text.toLowerCase().includes(eventItem.name.toLowerCase()));
      if (matchingEvents.length === 1) {
        setPendingDeletion(matchingEvents[0]!);
        setDeleteOptions(null);
        setDeleteError(null);
      } else setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Please say the exact event name you want to delete." }]);
      return;
    }

    const latestAssistantMessage = [...messages].reverse().find((chatMessage) => chatMessage.role === "assistant")?.text ?? "";
    const confirmedPublishEventName = getConfirmedPublishEventName(latestAssistantMessage);
    if (!eventDraft && !booking && !ticketTierWizard && confirmedPublishEventName) {
      if (isAffirmativeReply(text)) {
        await findDraftsToPublish(`publish "${confirmedPublishEventName}"`);
        return;
      }
      if (isNegativeReply(text)) {
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `Okay, I won’t publish “${confirmedPublishEventName}”.`}]);
        return;
      }
    }
    const assistantIsWaitingForPublish = /\b(?:confirm|confirmation)\b.{0,100}\bpublish\b|\bpublish\b.{0,140}\b(?:confirm|confirmation|which event|event name|would you like|do you want)\b|\b(?:would you like|do you want)\b.{0,100}\bpublish\b/i.test(latestAssistantMessage);
    if (!eventDraft && !booking && !ticketTierWizard && assistantIsWaitingForPublish && (isAffirmativeReply(text) || text.trim().length >= 2)) {
      await findDraftsToPublish(`publish ${text}`);
      return;
    }

    // Answers inside an active voice or text wizard belong to that wizard first.
    // Without this guard, short answers such as "VIP", "publish", or an event
    // name can be mistaken for a new global action and discard the current step.
    const hasActiveTask = Boolean(eventDraft || booking || ticketTierWizard);
    const isAdmin = user?.role === "admin";
    const isAdminPlatformIntent =
      /\b(?:organi[sz]ations?|orgs?|account|accounts|platform|site[- ]?manager|registered)\b/i.test(text);

    if (!hasActiveTask && isCampaignSendRequest(text)) {
      setBooking(null);
      setTicketTierWizard(null);
      setEventDraft(null);
      setWizardReview(false);
      setPublishOptions(null);
      setDeleteOptions(null);
      setPendingDeletion(null);
      setCampaignOptions(null);
      setPendingCampaignSend(null);
      await findCampaignsToSend();
      return;
    }

    if (!hasActiveTask && !isAdmin && !isAdminPlatformIntent && isDirectDeleteRequest(text)) {
      setBooking(null);
      setTicketTierWizard(null);
      setEventDraft(null);
      setWizardReview(false);
      setPublishOptions(null);
      setPendingDeletion(null);
      setDeleteOptions(null);
      await findEventsForDeletion(text);
      return;
    }

    const requestedEventUpdate = getDirectEventUpdate(text);
    if (!hasActiveTask && !isAdmin && !isAdminPlatformIntent && requestedEventUpdate) {
      setBooking(null);
      setTicketTierWizard(null);
      setEventDraft(null);
      setWizardReview(false);
      setPublishOptions(null);
      setDeleteOptions(null);
      setPendingDeletion(null);
      setCampaignOptions(null);
      setPendingCampaignSend(null);
      await findEventToUpdate(text, requestedEventUpdate);
      return;
    }

    if (booking) {
      await advanceBooking(text);
      return;
    }
    if (ticketTierWizard) {
      await advanceTicketTier(text);
      return;
    }

    if (!hasActiveTask && !isAdminPlatformIntent && !(isAdmin && !/\b(?:my|mere|meri|apne)\b/i.test(text)) && isTicketInventoryRequest(text)) {
      setEventDraft(null);
      setWizardReview(false);
      setPublishOptions(null);
      setDeleteOptions(null);
      setPendingDeletion(null);
      setCampaignOptions(null);
      setPendingCampaignSend(null);
      await answerTicketInventoryQuestion(text);
      return;
    }

    if (!hasActiveTask && !isAdmin && !isAdminPlatformIntent && isDirectPublishRequest(text)) {
      setEventDraft(null);
      setWizardReview(false);
      setWizardStep(0);
      setBooking(null);
      setTicketTierWizard(null);
      setPublishOptions(null);
      await findDraftsToPublish(text);
      return;
    }

    if (!hasActiveTask && isTicketBookingRequest(text, latestAssistantMessage)) {
      await startBookingWizard(text, latestAssistantMessage);
      return;
    }

    if (!hasActiveTask && isEventCreationRequest(text)) {
      if (!user) {
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Please sign in to your organization account before creating an event draft: /login" }]);
        return;
      }
      setEventDraft({ name: "", description: "", category: "", template: "modern", date: "", startTime: "", endTime: "", mode: "offline", venue: "", onlineLink: "", contactInfo: "" });
      setWizardStep(0);
      setWizardReview(false);
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "I’ll collect the event details one at a time. Your progress is shown below." }]);
      return;
    }

    if (eventDraft) {
      if (isEventCreationCancellation(text)) {
        setEventDraft(null);
        setWizardStep(0);
        setWizardReview(false);
        const language = detectChatLanguage(text);
        const response = language === "hindi"
          ? "ठीक है, इवेंट बनाना रोक दिया है। अब आप क्या करना चाहेंगे?"
          : language === "hinglish"
            ? "Theek hai, event banana cancel kar diya. Ab aap kya karna chahte hain?"
            : "Okay, I’ve stopped creating the event. What would you like to do instead?";
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: response }]);
        return;
      }
      if (wizardReview) {
        if (isAffirmativeReply(text) || isDraftSaveRequest(text)) void createEventDraft();
        else if (/\b(?:edit|change|badal|modify)\b|विवरण बदलो/i.test(text)) {
          setWizardReview(false);
          setWizardStep(0);
          setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Okay, let’s review the details again. I’ll ask them one at a time." }]);
        } else setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Say “create draft” to save these details, or “edit details” to review them again." }]);
        return;
      }
      const fields = getWizardFields(eventDraft);
      const field = fields[wizardStep];
      if (!field || wizardReview) return;
      const value = text.trim();
      let validationError = "";
      if (field === "name" && value.length < 3) validationError = "Please enter an event name with at least 3 characters.";
      if (field === "description" && value.length < 10) validationError = "Please add at least 10 characters to the description.";
      if (field === "category" && value.length < 2) validationError = "Please enter an event category.";
      if (field === "template" && !/^(classic|modern)$/i.test(value)) validationError = "Choose Classic or Modern.";
      const parsedEventDate = field === "date" ? parseDisplayDateToISO(value) : null;
      if (field === "date" && !parsedEventDate) validationError = "Enter a valid date in DD-MM-YYYY format, for example 18-04-2027.";
      const timeMatch = (field === "startTime" || field === "endTime") ? /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value) : null;
      if ((field === "startTime" || field === "endTime") && !timeMatch) validationError = "Enter a valid 24-hour time, such as 09:00 or 17:30.";
      if (field === "mode" && !/^(online|offline|in person|in-person)$/i.test(value)) validationError = "Choose online or offline.";
      if (field === "venue" && value.length < 2) validationError = "Please enter the venue or address.";
      if (field === "onlineLink" && !/^https?:\/\/.+\..+/.test(value)) validationError = "Enter a valid link starting with https:// or http://.";
      const normalizedValue = field === "date" ? parsedEventDate! : timeMatch ? `${timeMatch[1]!.padStart(2, "0")}:${timeMatch[2]}` : field === "mode" ? (/^online$/i.test(value) ? "online" : "offline") : field === "template" ? value.toLowerCase() : value;
      const nextDraft = { ...eventDraft, [field]: normalizedValue } as EventDraft;
      if ((field === "endTime" || field === "startTime") && nextDraft.startTime && nextDraft.endTime && nextDraft.endTime <= nextDraft.startTime) validationError = "End time must be later than start time.";
      if (validationError) {
        if (shouldSpeakThisReply) voiceAutoSpeakNextRef.current = true;
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", error: true, text: validationError }]);
        return;
      }
      setEventDraft(nextDraft);
      const nextFields = getWizardFields(nextDraft);
      if (wizardStep + 1 >= nextFields.length) setWizardReview(true);
      else setWizardStep((step) => step + 1);
      return;
    }

    setLoading(true);
    try {
      const currentPageContext = getAutomaticPageContext(location.pathname, user?.id ?? "guest");
      setPageContext(currentPageContext);
      const { data } = await api.post<ApiResponse<{ response: string; dataChanged?: boolean }>>("/chatbot/chat", {
        message: text,
        pageContext: currentPageContext || pageContext,
        // The server appends the current message itself, so history must contain only earlier turns.
        history: messages.filter((item) => item.id !== "welcome").slice(-12).map(({ role, text: content }) => ({ role, text: content })),
      });
      if (!data.success || !data.data?.response) throw new Error(data.error || "Could not get a response");
      if (data.data.dataChanged) void refreshOrganizationViews();
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: data.data!.response.replace(/\*\*(.*?)\*\*/g, "$1").trim() }]);
    } catch (error) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", error: true, text: getErrorMessage(error, "Something went wrong. Please try again.") }]);
    } finally {
      setLoading(false);
    }
  };

  const createEventDraft = async () => {
    if (!eventDraft || !user || loading) return;
    setLoading(true);
    try {
      const { data } = await api.post<ApiResponse<{ event: EventDto }>>("/events", {
        ...eventDraft,
        date: formatDateForChat(eventDraft.date),
        organizer: { name: user.name, email: user.email, phone: user.phone },
      });
      if (!data.success || !data.data?.event) throw new Error(data.error || "Could not create the event draft.");
      const event = data.data.event;
      await refreshOrganizationViews();
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `Your event draft “${event.name}” is ready. Review and publish it from your dashboard: /dashboard/events/${event.id}/wizard` }]);
      setEventDraft(null);
      setWizardReview(false);
      setWizardStep(0);
    } catch (error) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", error: true, text: getErrorMessage(error, "Could not create the event draft. Please check the details and try again.") }]);
    } finally {
      setLoading(false);
    }
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && window.innerWidth > 768) {
      event.preventDefault();
      void sendMessage(event);
    }
  };

  const startVoiceListening = () => {
    if (!voiceConversationActiveRef.current || !open || speechRecognitionRef.current) return;
    const RecognitionConstructor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!RecognitionConstructor) {
      setSpeechNotice("Voice input is unavailable in this browser. Try a current Chrome or Edge browser over HTTPS or localhost.");
      voiceConversationActiveRef.current = false;
      setIsVoiceConversationActive(false);
      return;
    }

    const recognition = new RecognitionConstructor();
    recognition.lang = navigator.language || "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const spokenText = Array.from(event.results)
        .slice(event.resultIndex)
        .filter((result) => result.isFinal)
        .map((result) => result[0].transcript.trim())
        .filter(Boolean)
        .join(" ");
      if (spokenText) {
        if (!voiceLanguageRef.current) voiceLanguageRef.current = detectChatLanguage(spokenText);
        setMessage((currentMessage) => [currentMessage.trim(), spokenText].filter(Boolean).join(" "));
        setSpeechNotice("I’ll send this after 2 seconds of silence. Tap the microphone to stop or type to edit first.");
        if (voiceAutoSendTimeoutRef.current !== null) window.clearTimeout(voiceAutoSendTimeoutRef.current);
        if (voiceCountdownIntervalRef.current !== null) window.clearInterval(voiceCountdownIntervalRef.current);
        setVoiceSendCountdown(2);
        voiceCountdownIntervalRef.current = window.setInterval(() => setVoiceSendCountdown((seconds) => Math.max(0, seconds - 1)), 1000);
        voiceAutoSendTimeoutRef.current = window.setTimeout(() => {
          voiceAutoSendTimeoutRef.current = null;
          if (voiceCountdownIntervalRef.current !== null) window.clearInterval(voiceCountdownIntervalRef.current);
          voiceCountdownIntervalRef.current = null;
          setVoiceSendCountdown(0);
          voiceAutoSpeakNextRef.current = true;
          autoVoiceSubmitRef.current = true;
          inputRef.current?.form?.requestSubmit();
        }, 2000);
      }
    };
    recognition.onerror = (event) => {
      const notice = event.error === "not-allowed" || event.error === "service-not-allowed"
        ? "Allow microphone access in your browser to use voice input."
        : event.error === "no-speech"
          ? "I didn’t hear anything. Tap the microphone to continue."
          : "Voice input stopped. Please try again.";
      setSpeechNotice(notice);
      setIsRecording(false);
      speechRecognitionRef.current = null;
      voiceConversationActiveRef.current = false;
      setIsVoiceConversationActive(false);
    };
    recognition.onend = () => {
      setIsRecording(false);
      speechRecognitionRef.current = null;
    };
    speechRecognitionRef.current = recognition;
    setIsRecording(true);
    try {
      recognition.start();
    } catch {
      speechRecognitionRef.current = null;
      setIsRecording(false);
      setSpeechNotice("Could not start voice input. Please check microphone access and try again.");
      voiceConversationActiveRef.current = false;
      setIsVoiceConversationActive(false);
    }
  };

  const stopVoiceConversation = () => {
    voiceConversationActiveRef.current = false;
    setIsVoiceConversationActive(false);
    setIsRecording(false);
    voiceAutoSpeakNextRef.current = false;
    autoVoiceSubmitRef.current = false;
    voiceSpeechSequenceRef.current += 1;
    window.speechSynthesis?.cancel();
    speechRecognitionRef.current?.stop();
    speechRecognitionRef.current = null;
    if (voiceAutoSendTimeoutRef.current !== null) window.clearTimeout(voiceAutoSendTimeoutRef.current);
    if (voiceCountdownIntervalRef.current !== null) window.clearInterval(voiceCountdownIntervalRef.current);
    voiceAutoSendTimeoutRef.current = null;
    voiceCountdownIntervalRef.current = null;
    setVoiceSendCountdown(0);
  };

  const toggleVoiceInput = () => {
    setSpeechNotice("");
    if (voiceConversationActiveRef.current) {
      stopVoiceConversation();
      return;
    }
    voiceConversationActiveRef.current = true;
    setIsVoiceConversationActive(true);
    lastVoicePromptRef.current = "";
    voiceLanguageRef.current = null;
    startVoiceListening();
  };

  return (
    <div className="fixed bottom-5 right-5 z-[70] sm:bottom-8 sm:right-9">
      <section className={`fixed inset-0 z-[70] flex flex-col overflow-hidden bg-white shadow-2xl transition duration-150 sm:inset-auto sm:bottom-[92px] sm:right-9 sm:h-[620px] sm:max-h-[calc(100vh-120px)] sm:w-[420px] sm:rounded-2xl ${open ? "pointer-events-auto scale-100 opacity-100" : "pointer-events-none scale-75 opacity-0 sm:origin-bottom-right sm:scale-50"}`} aria-label="EventCraft chatbot" aria-hidden={!open}>
        <header className="flex shrink-0 items-center justify-between bg-indigo-700 px-4 py-3 text-white sm:px-5">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center overflow-hidden rounded-full bg-white"><img src={chatbotLogo} alt="" className="h-full w-full object-cover" /></span>
            <div>
              <h2 className="text-xl font-bold tracking-wide leading-tight">EventCraft</h2>
              <span className="inline-block rounded-full bg-indigo-800/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-100">
                {user?.role === "admin" ? "Site Manager Admin" : user ? "Organizer" : "Guest"}
              </span>
            </div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-indigo-800" aria-label="Close chatbot"><ChevronDown size={28} /></button>
        </header>

        <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-4 py-6 sm:px-5" aria-live="polite">
          {messages.map((item, messageIndex) => item.role === "user" ? (
            <div key={item.id} className="flex flex-col items-end gap-2">
              <p className="max-w-[75%] whitespace-pre-wrap rounded-[13px] rounded-br-[3px] bg-indigo-700 px-4 py-3 text-[0.95rem] leading-6 text-white">{item.text}</p>
            </div>
          ) : (
            <div key={item.id} className="flex items-end gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-indigo-700"><img src={chatbotLogo} alt="" className="h-full w-full object-cover" /></span>
              <div className="max-w-[85%]">
                <div className={`whitespace-pre-wrap rounded-[13px] rounded-bl-[3px] px-4 py-3 text-[0.95rem] leading-6 ${item.error ? "bg-rose-50 text-rose-600" : "bg-indigo-50 text-slate-900"}`}>
                  <MessageText text={item.text} />
                </div>
                <div className="mt-1 flex items-center gap-1 pl-1">
                  <HoverTooltip text={speakingMessageId === item.id ? "Stop speaking" : "Read this answer aloud"}>
                    <button type="button" onClick={() => { if (speakingMessageId === item.id) { window.speechSynthesis.cancel(); setSpeakingMessageId(null); } else speakAnswer(item.text, item.id); }} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:bg-indigo-50 hover:text-indigo-700" aria-label={speakingMessageId === item.id ? "Stop speaking this answer" : "Speak this answer"}>
                      {speakingMessageId === item.id ? <VolumeX size={14} /> : <Volume2 size={14} />}{speakingMessageId === item.id ? "Stop" : "Speak"}
                    </button>
                  </HoverTooltip>
                  {user && item.id !== welcome.id && !item.error && <HoverTooltip text="Save a reviewed answer for your organization"><button type="button" onClick={() => startLearningFromMessage(messageIndex, item.text)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:bg-indigo-50 hover:text-indigo-700" aria-label="Teach EventCraft from this conversation"><BookPlus size={14} />Teach</button></HoverTooltip>}
                </div>
              </div>
            </div>
          ))}
          {learningDraft && <div className="ml-12 w-[calc(100%-3rem)] max-w-[360px] rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm"><div className="mb-3"><p className="font-semibold text-slate-900">Teach EventCraft from this conversation</p><p className="mt-1 text-xs leading-5 text-slate-500">Review the answer before saving. This note is private to your organization.</p></div><label className="mb-1 block text-xs font-medium text-slate-600">Question</label><textarea value={learningDraft.question} onChange={(event) => setLearningDraft({ ...learningDraft, question: event.target.value })} maxLength={240} rows={2} className="mb-3 w-full resize-y rounded-lg border border-slate-200 p-2.5 text-sm outline-none focus:border-indigo-500" /><label className="mb-1 block text-xs font-medium text-slate-600">Approved answer</label><textarea value={learningDraft.answer} onChange={(event) => setLearningDraft({ ...learningDraft, answer: event.target.value })} maxLength={3000} rows={4} className="w-full resize-y rounded-lg border border-slate-200 p-2.5 text-sm outline-none focus:border-indigo-500" />{learningError && <p className="mt-2 text-xs text-rose-600">{learningError}</p>}<div className="mt-3 flex gap-2"><button type="button" disabled={loading || learningDraft.question.trim().length < 3 || learningDraft.answer.trim().length < 3} onClick={() => void saveLearningNote()} className="rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50">Save learning</button><button type="button" disabled={loading} onClick={() => setLearningDraft(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">Cancel</button></div></div>}
          {eventDraft && currentWizardField && (
            <div className="flex items-end gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-indigo-700"><img src={chatbotLogo} alt="" className="h-full w-full object-cover" /></span>
              <div className="max-w-[85%] rounded-[13px] rounded-bl-[3px] bg-indigo-50 px-4 py-3 text-[0.95rem] leading-6 text-slate-900">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-indigo-600">{wizardQuestions[currentWizardField].hint}</p>
                <p>{wizardQuestions[currentWizardField].title}</p>
              </div>
            </div>
          )}
          {eventDraft && wizardReview && (
            <div className="ml-12 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 text-sm text-slate-700">
              <p className="mb-3 font-semibold text-slate-900">Review your event draft</p>
              <dl className="space-y-2">
                <div><dt className="font-medium text-slate-500">Name</dt><dd>{eventDraft.name}</dd></div>
                <div><dt className="font-medium text-slate-500">Description</dt><dd>{eventDraft.description}</dd></div>
                <div><dt className="font-medium text-slate-500">Category</dt><dd>{eventDraft.category}</dd></div>
                <div><dt className="font-medium text-slate-500">Page style</dt><dd className="capitalize">{eventDraft.template}</dd></div>
                <div><dt className="font-medium text-slate-500">Date and time</dt><dd>{formatDateForChat(eventDraft.date)} · {eventDraft.startTime}–{eventDraft.endTime}</dd></div>
                <div><dt className="font-medium text-slate-500">Format</dt><dd>{eventDraft.mode === "online" ? `Online · ${eventDraft.onlineLink}` : `In person · ${eventDraft.venue}`}</dd></div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => { setWizardReview(false); setWizardStep(Math.max(0, currentWizardFields.length - 1)); }} className="rounded-lg border border-indigo-200 bg-white px-3 py-2 font-medium text-indigo-700 hover:bg-indigo-100">Edit details</button>
                <button type="button" onClick={() => void createEventDraft()} disabled={loading} className="flex items-center gap-2 rounded-lg bg-indigo-700 px-3 py-2 font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"><Check size={16} />Create draft</button>
              </div>
            </div>
          )}
          {booking && (
            <div className="ml-12 w-[calc(100%-3rem)] max-w-[360px] rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
              <div className="mb-3 rounded-xl bg-indigo-50 px-3 py-2.5 text-sm leading-5 text-slate-800">
                {booking.stage === "event" && "Searching available published events…"}
                {booking.stage === "eventChoice" && (booking.results.length ? `Choose an event to register${booking.results.length === 1 ? "" : ` (${booking.results.length} found)`}:` : "No matching published events. Search below with another name or category.")}
                {booking.stage === "ticket" && (
                  <>
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-indigo-600">Step · Ticket Category</span>
                    Choose a ticket category for <span className="font-semibold">{booking.selectedEvent?.event.name}</span>.
                  </>
                )}
                {booking.stage === "quantity" && (
                  <>
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-indigo-600">Step · Quantity</span>
                    How many <span className="font-semibold">{booking.selectedTicket?.name}</span> tickets would you like? ({booking.selectedTicket?.remainingSeats ?? 0} left · up to 10)
                    {/^\d+$/.test(message.trim()) && Number(message.trim()) > 0 && (
                      <span className="mt-1 block text-xs font-medium text-indigo-700">
                        Estimated total: ₹{((booking.selectedTicket?.price ?? 0) * Number(message)).toLocaleString("en-IN")}
                      </span>
                    )}
                  </>
                )}
                {booking.stage === "attendee" && currentBookingField && (
                  <>
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-indigo-600">
                      {booking.editingFieldFromReview ? "Edit detail" : `Attendee details · ${booking.fieldIndex + 1} of ${bookingFields.length}`}
                    </span>
                    {currentBookingField.label}
                    {currentBookingField.required && <span className="text-rose-600"> *</span>}
                    {!currentBookingField.required && <span className="mt-1 block text-xs text-slate-500">Optional · type “skip” to continue</span>}
                  </>
                )}
                {booking.stage === "review" && (
                  <>
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-indigo-600">Final Check · Review Details</span>
                    Review your registration details before we send your verification OTP.
                  </>
                )}
                {booking.stage === "otp" && (
                  <>
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-indigo-600">Verification · Email OTP</span>
                    Enter the 6-digit verification code sent to <span className="font-semibold">{booking.email}</span>.{" "}
                    {booking.selectedTicket?.price ? "After OTP verification, Razorpay checkout will open for payment." : "After OTP verification, your free ticket will be confirmed."}
                  </>
                )}
                {booking.stage === "payment" && (
                  <>
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-indigo-600">Payment · Razorpay Checkout</span>
                    Complete your ₹{((booking.paymentOrder?.amount ?? 0) / 100).toLocaleString("en-IN")} payment in Razorpay to confirm your ticket.
                  </>
                )}
              </div>

              {booking.stage === "eventChoice" && (
                <div className="space-y-2">
                  {booking.results.map((result) => (
                    <button
                      key={result.slug}
                      type="button"
                      disabled={!result.availability.isOpen || loading}
                      onClick={() => void selectBookingEvent(result)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left transition hover:border-indigo-400 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="block text-sm font-semibold text-slate-900">{result.name}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {result.category}
                        {result.date ? ` · ${new Date(result.date).toLocaleDateString()}` : ""}
                        {result.tickets.length > 0 && ` · ${Math.min(...result.tickets.map((t) => t.price)) > 0 ? `From ₹${Math.min(...result.tickets.map((t) => t.price)).toLocaleString("en-IN")}` : "Free"}`}
                      </span>
                      {!result.availability.isOpen && <span className="mt-1 block text-xs text-rose-600">{result.availability.message}</span>}
                    </button>
                  ))}
                  {booking.query && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void searchBookingEvents("")}
                      className="px-1 py-1 text-xs font-medium text-indigo-700 hover:underline"
                    >
                      Show all open events
                    </button>
                  )}
                </div>
              )}

              {booking.stage === "ticket" && (
                <div className="space-y-2">
                  {booking.selectedEvent?.tickets.map((ticket) => (
                    <button
                      key={ticket.id}
                      type="button"
                      disabled={ticket.remainingSeats <= 0 || loading}
                      onClick={() => chooseBookingTicket(ticket)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-left transition hover:border-indigo-400 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">
                          {ticket.name}{" "}
                          <span className="font-normal text-slate-500">
                            {ticket.price > 0 ? `· ₹${ticket.price.toLocaleString("en-IN")}` : "· Free"}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {ticket.remainingSeats} left{ticket.description ? ` · ${ticket.description}` : ""}
                        </span>
                      </span>
                      <span className="text-indigo-600">›</span>
                    </button>
                  ))}
                </div>
              )}

              {booking.stage === "quantity" && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4].filter((count) => count <= Math.min(10, booking.selectedTicket?.remainingSeats ?? 0)).map((count) => (
                    <button
                      key={count}
                      type="button"
                      disabled={loading}
                      onClick={() => void advanceBooking(String(count))}
                      className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      {count} {count === 1 ? "ticket" : "tickets"} · ₹{((booking.selectedTicket?.price ?? 0) * count).toLocaleString("en-IN")}
                    </button>
                  ))}
                </div>
              )}

              {booking.stage === "attendee" && (currentBookingField?.options?.length ?? 0) > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {currentBookingField?.options?.map((option) => (
                    <button
                      key={option}
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        if (currentBookingField.type === "dropdown" || currentBookingField.type === "radio") {
                          setMessage("");
                          void advanceBooking(option);
                        } else {
                          setMessage((current) => (current ? `${current}, ${option}` : option));
                        }
                      }}
                      className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      {option}
                    </button>
                  ))}
                </div>
              )}

              {booking.stage === "review" && booking.selectedEvent && booking.selectedTicket && (
                <div className="space-y-3 text-xs text-slate-700">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Event</p>
                        <p className="font-semibold text-slate-900">{booking.selectedEvent.event.name}</p>
                      </div>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => setBooking({ ...booking, stage: "eventChoice" })}
                        className="shrink-0 font-medium text-indigo-700 hover:underline"
                      >
                        Change
                      </button>
                    </div>
                    <div className="flex items-start justify-between gap-2 border-t border-slate-200/80 pt-2">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Ticket & Total</p>
                        <p className="font-semibold text-slate-900">
                          {booking.selectedTicket.name} × {booking.quantity}{" "}
                          <span className="text-indigo-700">
                            ({booking.selectedTicket.price > 0
                              ? `₹${(booking.selectedTicket.price * booking.quantity).toLocaleString("en-IN")}`
                              : "Free"})
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => setBooking({ ...booking, stage: "ticket" })}
                        className="shrink-0 font-medium text-indigo-700 hover:underline"
                      >
                        Change
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                    {bookingFields.map((field, index) => (
                      <div key={field.id} className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-b-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-400">{field.label}</p>
                          <p className="break-words font-medium text-slate-900">
                            {formatBookingAnswerForDisplay(booking.answers[field.id])}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => goToBookingField(index, true)}
                          className="shrink-0 font-medium text-indigo-700 hover:underline"
                        >
                          Edit
                        </button>
                      </div>
                    ))}
                  </div>

                  <p className="rounded-lg bg-indigo-50/80 px-2.5 py-2 text-[11px] leading-4 text-slate-600">
                    {booking.selectedTicket.price > 0
                      ? `Next: Verify your email (${String(booking.answers.email ?? "")}) via 6-digit OTP, then complete ₹${(booking.selectedTicket.price * booking.quantity).toLocaleString("en-IN")} payment in Razorpay.`
                      : `Next: Verify your email (${String(booking.answers.email ?? "")}) via 6-digit OTP to confirm your free ticket.`}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => goToBookingField(0, false)}
                      className="flex-1 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60"
                    >
                      Edit details
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void submitBookingReview()}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
                    >
                      <Check size={14} />
                      {loading ? "Sending OTP…" : "Submit"}
                    </button>
                  </div>
                </div>
              )}

              {booking.stage === "otp" && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={loading || bookingCooldown > 0}
                    onClick={() => void resendBookingOtp()}
                    className="text-xs font-medium text-indigo-700 disabled:text-slate-400"
                  >
                    {bookingCooldown > 0 ? `Resend code in ${bookingCooldown}s` : "Resend verification code"}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => setBooking({ ...booking, stage: "review", otp: undefined })}
                    className="text-xs font-medium text-slate-600 hover:text-indigo-700 hover:underline"
                  >
                    Edit details
                  </button>
                </div>
              )}

              {booking.stage === "payment" && (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void retryBookingPayment()}
                    className="mt-1 w-full rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
                  >
                    {loading ? "Opening checkout…" : `Pay ₹${((booking.paymentOrder?.amount ?? 0) / 100).toLocaleString("en-IN")} with Razorpay`}
                  </button>
                </div>
              )}

              {bookingError && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">{bookingError}</p>}

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2">
                {["ticket", "quantity", "attendee"].includes(booking.stage) ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={goBackBookingStep}
                    className="text-xs font-medium text-slate-600 hover:text-indigo-700"
                  >
                    ← {booking.editingFieldFromReview ? "Back to review" : "Back"}
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  disabled={loading}
                  onClick={cancelBooking}
                  className="text-xs font-medium text-slate-500 hover:text-rose-600"
                >
                  Cancel booking
                </button>
              </div>
            </div>
          )}
          {publishOptions && publishOptions.length > 0 && (
            <div className="ml-12 w-[calc(100%-3rem)] max-w-[360px] rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
              <p className="mb-3 text-sm font-semibold text-slate-800">{publishError ? "Try publishing this event again" : "Choose an event to publish"}</p>
              <div className="space-y-2">{publishOptions.map((eventToPublish) => <button key={eventToPublish.id} type="button" disabled={loading} onClick={() => void publishEventByName(eventToPublish)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left transition hover:border-indigo-400 hover:bg-indigo-50 disabled:opacity-60"><span className="block text-sm font-semibold text-slate-900">{eventToPublish.name}</span><span className="mt-0.5 block text-xs text-slate-500">{eventToPublish.category}{eventToPublish.date ? ` · ${new Date(eventToPublish.date).toLocaleDateString()}` : ""} · {eventToPublish.status}</span></button>)}</div>
              {publishError && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">{publishError}</p>}
              {publishError?.toLowerCase().includes("at least one ticket category") && <button type="button" onClick={() => { const eventToUpdate = publishOptions[0]!; setTicketTierWizard({ event: eventToUpdate, step: 0, name: "", quantity: "", price: "" }); setTicketTierError(null); setPublishOptions(null); setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `Let’s add a ticket category to “${eventToUpdate.name}”. I’ll ask for one detail at a time.` }]); }} className="mt-3 w-full rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-800">Add ticket category</button>}
            </div>
          )}
          {ticketTierWizard && <div className="ml-12 w-[calc(100%-3rem)] max-w-[360px] rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm"><div className="mb-3 rounded-xl bg-indigo-50 px-3 py-2.5 text-sm leading-5 text-slate-800"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-indigo-600">Ticket category · Step {ticketTierWizard.step + 1} of 3</span>{ticketTierWizard.step === 0 ? `What should the ticket category be called for “${ticketTierWizard.event.name}”?` : ticketTierWizard.step === 1 ? `How many “${ticketTierWizard.name}” tickets should be available?` : `What is the price in rupees for “${ticketTierWizard.name}”? Enter 0 for a free ticket.`}{ticketTierWizard.step === 2 && <span className="mt-1 block text-xs text-slate-600">Capacity: {ticketTierWizard.quantity} seats</span>}</div>{ticketTierError && <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">{ticketTierError}</p>}</div>}
          {deleteOptions && deleteOptions.length > 0 && <div className="ml-12 w-[calc(100%-3rem)] max-w-[360px] rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm"><p className="mb-3 text-sm font-semibold text-slate-800">Choose the event by name</p><div className="space-y-2">{deleteOptions.map((eventToDelete) => <button key={eventToDelete.id} type="button" disabled={loading} onClick={() => { setPendingDeletion(eventToDelete); setDeleteOptions(null); setDeleteError(null); }} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left hover:border-indigo-400 hover:bg-indigo-50 disabled:opacity-60"><span className="block text-sm font-semibold text-slate-900">{eventToDelete.name}</span><span className="mt-0.5 block text-xs text-slate-500">{eventToDelete.category}{eventToDelete.date ? ` · ${new Date(eventToDelete.date).toLocaleDateString()}` : ""} · {eventToDelete.status}</span></button>)}</div><button type="button" onClick={cancelDeletion} className="mt-3 text-xs font-medium text-slate-500 hover:text-slate-800">Cancel</button></div>}
          {pendingEventUpdate && <div className="ml-12 w-[calc(100%-3rem)] max-w-[360px] rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm"><p className="mb-3 text-sm font-semibold text-slate-800">Choose the event to update</p><p className="mb-3 text-xs text-slate-500">Change {pendingEventUpdate.field} to “{pendingEventUpdate.value}”</p><div className="space-y-2">{pendingEventUpdate.events.map((eventToUpdate) => <button key={eventToUpdate.id} type="button" disabled={loading} onClick={() => void applyEventUpdate(eventToUpdate, pendingEventUpdate.field, pendingEventUpdate.value, pendingEventUpdate.requestText)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left hover:border-indigo-400 hover:bg-indigo-50 disabled:opacity-60"><span className="block text-sm font-semibold text-slate-900">{eventToUpdate.name}</span><span className="mt-0.5 block text-xs text-slate-500">{eventToUpdate.category}{eventToUpdate.date ? ` · ${new Date(eventToUpdate.date).toLocaleDateString()}` : ""}</span></button>)}</div>{eventUpdateError && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">{eventUpdateError}</p>}<button type="button" disabled={loading} onClick={() => setPendingEventUpdate(null)} className="mt-3 text-xs font-medium text-slate-500 hover:text-slate-800">Cancel</button></div>}
          {pendingDeletion && <div className="ml-12 w-[calc(100%-3rem)] max-w-[360px] rounded-2xl border border-rose-200 bg-white p-4 shadow-sm"><p className="text-sm font-semibold leading-5 text-slate-900">Are you sure you want to delete “{pendingDeletion.name}”?</p><p className="mt-2 text-xs leading-5 text-slate-600">This permanently removes the event, its ticket categories, and registration records. This cannot be undone.</p>{deleteError && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">{deleteError}</p>}<div className="mt-4 flex gap-2"><button type="button" disabled={loading} onClick={() => void deleteSelectedEvent(pendingDeletion)} className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60">{loading ? "Deleting…" : "Yes, delete it"}</button><button type="button" disabled={loading} onClick={cancelDeletion} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">No, keep it</button></div></div>}
          {campaignOptions && campaignOptions.length > 0 && <div className="ml-12 w-[calc(100%-3rem)] max-w-[360px] rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm"><p className="mb-3 text-sm font-semibold text-slate-800">Choose a campaign to review</p><div className="space-y-2">{campaignOptions.map((campaign) => <button key={campaign.id} type="button" disabled={loading} onClick={() => chooseCampaignToSend(campaign)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left hover:border-indigo-400 hover:bg-indigo-50 disabled:opacity-60"><span className="block text-sm font-semibold text-slate-900">{campaign.subject}</span><span className="mt-1 block text-xs text-slate-500">Audience: {campaign.audienceStatus}{campaign.audienceTag ? ` · ${campaign.audienceTag}` : ""}</span></button>)}</div><button type="button" onClick={cancelCampaignSend} className="mt-3 text-xs font-medium text-slate-500 hover:text-slate-800">Cancel</button></div>}
          {pendingCampaignSend && <div className="ml-12 w-[calc(100%-3rem)] max-w-[360px] rounded-2xl border border-amber-200 bg-white p-4 shadow-sm"><p className="text-sm font-semibold text-slate-900">Send “{pendingCampaignSend.subject}”?</p><div className="mt-3 max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-700">{pendingCampaignSend.body}</div><p className="mt-3 text-xs leading-5 text-slate-600">Audience: {pendingCampaignSend.audienceStatus}{pendingCampaignSend.audienceTag ? ` · ${pendingCampaignSend.audienceTag}` : ""}. This will email eligible contacts who opted in; sent emails cannot be recalled.</p>{campaignSendError && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">{campaignSendError}</p>}<div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={loading} onClick={() => void sendSelectedCampaign(pendingCampaignSend)} className="rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60">{loading ? "Sending…" : "Yes, send campaign"}</button><button type="button" disabled={loading} onClick={cancelCampaignSend} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">No, keep as draft</button></div></div>}
          {loading && <div className="flex items-end gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-700 text-white"><Bot size={18} /></span><div className="rounded-xl bg-indigo-50 px-4 py-5"><span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-indigo-500" style={{ animationDelay: `${i * 120}ms` }} />)}</span></div></div>}
        </div>

        <footer className="w-full shrink-0 bg-white px-4 pb-5 pt-3 sm:px-5">
          {eventDraft && (
            <div className="mb-3 px-1" aria-label={`Event form progress: ${wizardProgress}%`}>
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-500"><span>{wizardReview ? "Ready to review" : `Step ${wizardStep + 1} of ${currentWizardFields.length}`}</span><span>{wizardProgress}% complete</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-indigo-100"><div className="h-full rounded-full bg-indigo-600 transition-all duration-300" style={{ width: `${wizardProgress}%` }} /></div>
            </div>
          )}
          {booking && <div className="mb-3 px-1" aria-label={`Booking progress: ${bookingProgress}%`}><div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-500"><span>Booking progress</span><span>{bookingCompleted} of {bookingStepTotal} · {bookingProgress}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-indigo-100"><div className="h-full rounded-full bg-indigo-600 transition-all duration-300" style={{ width: `${bookingProgress}%` }} /></div></div>}
          {ticketTierWizard && <div className="mb-3 px-1" aria-label={`Ticket form progress: ${Math.round((ticketTierWizard.step / 3) * 100)}%`}><div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-500"><span>Ticket category progress</span><span>{ticketTierWizard.step} of 3 · {Math.round((ticketTierWizard.step / 3) * 100)}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-indigo-100"><div className="h-full rounded-full bg-indigo-600 transition-all duration-300" style={{ width: `${Math.round((ticketTierWizard.step / 3) * 100)}%` }} /></div></div>}
          {isVoiceConversationActive && <p className="mb-2 px-2 text-xs font-medium text-indigo-600" role="status">{isRecording ? "Listening… speak your answer." : speakingMessageId ? "Speaking the next step…" : loading ? "Working on it…" : "Voice conversation is on. I’ll listen after each question."}</p>}
          {canShowComposer && <form onSubmit={sendMessage} className="relative flex min-w-0 items-end rounded-[24px] border border-indigo-200 bg-white shadow-sm transition focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-100">
              <textarea ref={inputRef} value={message} onChange={(event) => { setMessage((booking?.stage === "otp" ? event.target.value.replace(/\D/g, "").slice(0, 6) : event.target.value)); if (voiceAutoSendTimeoutRef.current !== null) { window.clearTimeout(voiceAutoSendTimeoutRef.current); voiceAutoSendTimeoutRef.current = null; if (voiceCountdownIntervalRef.current !== null) window.clearInterval(voiceCountdownIntervalRef.current); voiceCountdownIntervalRef.current = null; setVoiceSendCountdown(0); voiceAutoSpeakNextRef.current = false; autoVoiceSubmitRef.current = false; setSpeechNotice("Message edited. Press send when you’re ready."); } }} onKeyDown={onInputKeyDown} required rows={1} maxLength={booking?.stage === "otp" ? 6 : 2000} placeholder={wizardReview ? "Say “create draft” or “edit details”" : booking?.stage === "eventChoice" ? "Search event name or click one above" : booking?.stage === "ticket" ? "Click a ticket above or type its name" : booking?.stage === "review" ? "Click Submit or Edit details (or type “submit”)" : ticketTierWizard ? ["Ticket category name", "Number of seats", "Price in INR"][ticketTierWizard.step] : booking?.stage === "otp" ? "6-digit code" : booking?.stage === "quantity" ? "Number of tickets" : currentBookingField ? currentBookingField.placeholder || `Enter ${currentBookingField.label}` : currentWizardField ? wizardQuestions[currentWizardField].placeholder : "Ask EventCraft…"} className="max-h-[180px] min-h-[48px] min-w-0 flex-1 resize-none rounded-[inherit] border-0 bg-transparent px-4 py-3 text-[0.95rem] leading-6 outline-none placeholder:text-slate-400" aria-label={ticketTierWizard ? "Ticket category detail" : currentBookingField?.label || (currentWizardField ? wizardQuestions[currentWizardField].title : "Message to EventCraft assistant")} />
              <div className="flex h-[47px] items-center gap-1 pr-2">
                <HoverTooltip text={isVoiceConversationActive ? "Stop voice conversation" : "Speak your message"}>
                  <button type="button" onClick={toggleVoiceInput} disabled={loading} className={`grid h-9 w-9 place-items-center rounded-full transition ${isVoiceConversationActive ? "animate-pulse bg-rose-50 text-rose-600" : "text-indigo-500 hover:bg-indigo-50"} disabled:opacity-50`} aria-label={isVoiceConversationActive ? "Stop voice conversation" : "Start voice conversation"}>{isVoiceConversationActive ? <MicOff size={19} /> : <Mic size={19} />}</button>
                </HoverTooltip>
                {canSend && <button type="submit" className="grid h-9 w-9 place-items-center rounded-full bg-indigo-700 text-white hover:bg-indigo-800" aria-label={eventDraft ? "Save and continue" : "Send message"}><ArrowUp size={19} /></button>}
              </div>
            </form>}
          {(voiceSendCountdown > 0 || speechNotice) && <p role="status" className={`mt-2 px-2 text-xs ${voiceSendCountdown > 0 || speechNotice.startsWith("Message edited") || speechNotice.startsWith("I’ll send") ? "text-indigo-600" : "text-rose-600"}`}>{voiceSendCountdown > 0 ? `Sending your question in ${voiceSendCountdown}…` : speechNotice}</p>}
        </footer>
      </section>
      <button type="button" onClick={() => setOpen((value) => !value)} className={`grid h-14 w-14 place-items-center overflow-hidden rounded-full bg-indigo-700 text-white shadow-lg transition hover:bg-indigo-800 ${open ? "rotate-90" : ""}`} aria-label={open ? "Close chatbot" : "Open chatbot"}>
        {open ? <X size={24} /> : <img src={chatbotLogo} alt="Open EventCraft assistant" className="h-full w-full object-cover" />}
      </button>
    </div>
  );
}
