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
type BookingStage = "event" | "eventChoice" | "ticket" | "quantity" | "attendee" | "otp" | "payment";
type BookingWizard = {
  stage: BookingStage;
  query: string;
  results: PublicEventSearchItemDto[];
  selectedEvent?: PublicEventResponse<EventDto>;
  selectedTicket?: TicketCategoryDto;
  quantity: number;
  answers: Record<string, unknown>;
  fieldIndex: number;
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
  date: { title: "What date will it take place?", hint: "Step 5 · Event date", placeholder: "YYYY-MM-DD (e.g. 2027-04-18)" },
  startTime: { title: "What time does it start?", hint: "Step 6 · Start time", placeholder: "24-hour time, e.g. 10:00" },
  endTime: { title: "What time does it end?", hint: "Step 7 · End time", placeholder: "24-hour time, e.g. 17:00" },
  mode: { title: "Will it be online or in person?", hint: "Step 8 · Event format", placeholder: "Type online or offline" },
  venue: { title: "Where will the event take place?", hint: "Step 9 · Venue", placeholder: "Venue name or address" },
  onlineLink: { title: "What is the online event link?", hint: "Step 9 · Online access", placeholder: "https://..." },
};

function getWizardFields(draft: EventDraft): EventWizardField[] {
  return ["name", "description", "category", "template", "date", "startTime", "endTime", "mode", draft.mode === "online" ? "onlineLink" : "venue"];
}

function isDirectPublishRequest(text: string): boolean {
  const cleanedText = text.trim();
  if (/\b(don't|do not|can't|cannot|how|why|should i|can i|not yet|still draft|failed)\b/i.test(cleanedText)) return false;
  return /^(?:(?:yes|okay|ok|please)\s+)*(?:publish(?:\s+(?:it|this|the event|my event))?|go live|make (?:it|the event|my event) live|put (?:it|the event) live)(?:\s+(?:now|please))?[.!]*$/i.test(cleanedText)
    || /^i (?:want|would like) to publish (?:it|this|the event|my event)(?:\s+please)?[.!]*$/i.test(cleanedText);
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
  return /\b(?:vip|general|ticket|tickets|seat|seats|capacity|available\s+seats|claimed\s+seats)\b/i.test(text)
    && /\b(?:how many|total|count|number|seats?|tickets?|capacity|available|claimed|left|kitne|kitni|kitna|bache|bachi|remaining)\b/i.test(text);
}

function getLocalizedInventoryText(text: string, english: string, hinglish: string, hindi: string): string {
  if (/[\u0900-\u097f]/u.test(text)) return hindi;
  if (/\b(?:kitne|kitni|kitna|hai|hain|bache|bachi|mere|meri|mein|ke|ki|ka)\b/i.test(text)) return hinglish;
  return english;
}

function getAutomaticPageContext(pathname: string, organizationId: string): string {
  const pageRoot = document.querySelector("main") ?? document.body;
  const pageLabels = Array.from(pageRoot.querySelectorAll("h1, h2, h3, label, button, [role='tab'], summary"))
    .map((element) => element.getAttribute("aria-label") || element.textContent || "")
    .map((label) => label.replace(/\s+/g, " ").trim())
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
  const parts = text.split(/(\/(?:event\/[a-z0-9-]+(?:\/confirmation\/[a-z0-9-]+)?|dashboard(?:\/events(?:\/(?:new|[a-f0-9]+(?:\/(?:wizard|preview))?)?)?|\/(?:contacts|campaigns|chatbot-learning|profile))?|login))/gi);
  return <>{parts.map((part, index) => /^\/(?:event\/[a-z0-9-]+(?:\/confirmation\/[a-z0-9-]+)?|dashboard(?:\/events(?:\/(?:new|[a-f0-9]+(?:\/(?:wizard|preview))?)?)?|\/(?:contacts|campaigns|chatbot-learning|profile))?|login)$/i.test(part)
    ? <Link key={`${part}-${index}`} to={part} className="font-semibold text-indigo-700 underline">{part.includes("/confirmation/") ? "View booking confirmation" : part.startsWith("/event/") ? "Open event registration" : part === "/login" ? "Sign in" : part.includes("/chatbot-learning") ? "Open chatbot learning" : part.includes("/contacts") ? "Open contacts" : part.includes("/campaigns") ? "Open email campaigns" : part.includes("/profile") ? "Open organization profile" : part.startsWith("/dashboard/events") ? "Open event management" : "Open dashboard"}</Link>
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
  const canSend = useMemo(() => Boolean(message.trim()) && !loading, [message, loading]);
  const currentWizardFields = eventDraft ? getWizardFields(eventDraft) : [];
  const currentWizardField = eventDraft && !wizardReview ? currentWizardFields[wizardStep] : undefined;
  const wizardProgress = eventDraft ? (wizardReview ? 100 : Math.round((wizardStep / currentWizardFields.length) * 100)) : 0;
  const bookingFields = booking?.selectedEvent ? [...booking.selectedEvent.event.formFields].sort((a, b) => a.order - b.order) : [];
  const currentBookingField = booking?.stage === "attendee" ? bookingFields[booking.fieldIndex] : undefined;
  const bookingPaid = Boolean(booking?.selectedTicket && booking.selectedTicket.price > 0);
  const bookingHasQuantity = bookingPaid;
  const bookingStepTotal = booking?.selectedEvent
    ? 2 + (bookingHasQuantity ? 1 : 0) + bookingFields.length + 1 + (bookingPaid ? 1 : 0)
    : 3;
  const bookingCompleted = !booking ? 0 : booking.stage === "event" ? 0
    : booking.stage === "eventChoice" || booking.stage === "ticket" ? 1
      : booking.stage === "quantity" ? 2
        : booking.stage === "attendee" ? 2 + (bookingHasQuantity ? 1 : 0) + booking.fieldIndex
          : booking.stage === "otp" ? 2 + (bookingHasQuantity ? 1 : 0) + bookingFields.length
            : bookingStepTotal - 1;
  const bookingProgress = booking ? Math.min(100, Math.round((bookingCompleted / bookingStepTotal) * 100)) : 0;

  useEffect(() => {
    const capturePage = () => setPageContext(getAutomaticPageContext(location.pathname, user?.id ?? "guest"));
    const timer = window.setTimeout(capturePage, 200);
    return () => window.clearTimeout(timer);
  }, [location.pathname, user?.id]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading, open, booking, bookingError]);

  useEffect(() => {
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.role !== "assistant" || !voiceAutoSpeakNextRef.current) return;
    voiceAutoSpeakNextRef.current = false;
    speakAnswer(lastMessage.text, lastMessage.id);
  }, [messages]);

  useEffect(() => {
    if (bookingCooldown <= 0) return;
    const timer = window.setTimeout(() => setBookingCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [bookingCooldown]);

  useEffect(() => {
    if (open || !speechRecognitionRef.current) return;
    speechRecognitionRef.current.stop();
  }, [open]);

  useEffect(() => () => {
    if (voiceAutoSendTimeoutRef.current !== null) window.clearTimeout(voiceAutoSendTimeoutRef.current);
    if (voiceCountdownIntervalRef.current !== null) window.clearInterval(voiceCountdownIntervalRef.current);
    speechRecognitionRef.current?.stop();
    window.speechSynthesis?.cancel();
  }, []);

  const finishBooking = (confirmation: RegistrationConfirmationDto, slug: string) => {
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

  const searchBookingEvents = async (query: string) => {
    if (query.trim().length < 2) {
      setBookingError("Enter at least 2 characters so I can find the event.");
      return;
    }
    setLoading(true);
    setBookingError(null);
    try {
      const { data } = await api.get<ApiResponse<{ events: PublicEventSearchItemDto[] }>>("/public/events/search", { params: { query: query.trim() } });
      if (!data.success || !data.data) throw new Error(data.error || "Could not search events.");
      setBooking((current) => current ? { ...current, stage: "eventChoice", query, results: data.data!.events } : current);
      if (!data.data.events.length) setBookingError("I couldn’t find a published event with that name. Try another event name or category.");
    } catch (error) {
      setBookingError(getErrorMessage(error, "Could not search published events. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const selectBookingEvent = async (result: PublicEventSearchItemDto) => {
    setLoading(true);
    setBookingError(null);
    try {
      const { data } = await api.get<ApiResponse<PublicEventResponse<EventDto>>>(`/public/events/${result.slug}`);
      if (!data.success || !data.data) throw new Error(data.error || "Could not load this event.");
      if (!data.data.availability.isOpen) {
        setBookingError(data.data.availability.message);
        return;
      }
      setBooking((current) => current ? { ...current, stage: "ticket", selectedEvent: data.data, selectedTicket: undefined, quantity: 1, answers: {}, fieldIndex: 0 } : current);
    } catch (error) {
      setBookingError(getErrorMessage(error, "Could not load this event. Please choose another."));
    } finally {
      setLoading(false);
    }
  };

  const chooseBookingTicket = (ticket: TicketCategoryDto) => {
    if (!booking || !booking.selectedEvent || ticket.remainingSeats < 1) return;
    const paid = ticket.price > 0;
    setBookingError(null);
    setBooking({ ...booking, selectedTicket: ticket, quantity: 1, stage: paid ? "quantity" : "attendee", fieldIndex: 0 });
    setBookingError(null);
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
      await searchBookingEvents(enteredText);
      return;
    }
    if (booking.stage === "quantity") {
      const maxAllowedQuantity = Math.min(10, booking.selectedTicket?.remainingSeats ?? 0);
      const requestedQuantity = Number(enteredText);
      if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > maxAllowedQuantity) {
        setBookingError(`Enter a whole number from 1 to ${maxAllowedQuantity}.`);
        return;
      }
      setBooking({ ...booking, quantity: requestedQuantity, stage: "attendee", fieldIndex: 0 });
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
      if (nextIndex < bookingFields.length) {
        setBooking({ ...booking, answers, fieldIndex: nextIndex });
        return;
      }
      if (!booking.selectedEvent || !booking.selectedTicket) return;
      setLoading(true);
      try {
        const { data } = await api.post<ApiResponse<OtpIssuedResponse>>(`/public/events/${booking.selectedEvent.event.slug}/send-otp`, {
          ticketCategoryId: booking.selectedTicket.id,
          quantity: booking.quantity,
          answers,
        });
        if (!data.success || !data.data) throw new Error(data.error || "Could not send the verification code.");
        setBooking({ ...booking, answers, fieldIndex: nextIndex, stage: "otp", email: data.data.email || String(answers.email ?? "") });
        setBookingCooldown(data.data.resendCooldownSeconds || 60);
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: `I sent a verification code to ${data.data!.email || String(answers.email ?? "")}. Enter it below${booking.selectedTicket!.price > 0 ? " to open Razorpay checkout" : " to confirm your free ticket"}.` }]);
      } catch (error) {
        setBooking({ ...booking, answers });
        setBookingError(getErrorMessage(error, "Could not send the verification code. Please check your details and try again."));
      } finally {
        setLoading(false);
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

  const findDraftsToPublish = async () => {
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
      const draftEvents = organizationEvents.filter((organizationEvent) => organizationEvent.status === "draft");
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
      const seatCount = Number(enteredValue);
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
      const normalizedRequest = requestText.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
      const requestWords = new Set(normalizedRequest.split(" ").filter((word) => word.length > 2 && !["how", "many", "total", "number", "seats", "seat", "tickets", "ticket", "capacity", "available", "claimed", "left", "count", "show", "tell", "please", "kitne", "kitni", "kitna", "bache", "bachi", "hai", "hain", "mein", "ke", "ki", "ka", "the", "for", "in", "of", "event", "events", "my", "mere", "meri", "mujhe"].includes(word)));
      const scoredEvents = eventResponse.data.events.map((eventItem) => {
        const eventWords = eventItem.name.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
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
      const eventWords = selectedEvent.name.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
      const requestedTicketWords = [...requestWords].filter((word) => !eventWords.includes(word));
      const matchingTickets = ticketResponse.data.tickets.filter((ticket) => {
        const ticketWords = ticket.name.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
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

  const speakAnswer = (answerText: string, messageId: string) => {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      setSpeechNotice("Spoken answers are not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(answerText.replace(/\/(?:dashboard|event)\S*/g, ""));
    const language = /[\u0900-\u097f]/u.test(answerText) || /\b(?:hai|hain|aap|ke|ki|mein|kya|kaise)\b/i.test(answerText) ? "hi-IN" : navigator.language || "en-IN";
    const availableVoices = window.speechSynthesis.getVoices();
    const languageVoices = availableVoices.filter((voice) => voice.lang.toLowerCase().startsWith(language.slice(0, 2).toLowerCase()));
    const naturalVoice = languageVoices.find((voice) => /natural|neural|google|microsoft/i.test(voice.name)) || languageVoices[0];
    if (naturalVoice) utterance.voice = naturalVoice;
    utterance.lang = language;
    utterance.rate = 0.96;
    utterance.pitch = 1;
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);
    setSpeakingMessageId(messageId);
    window.speechSynthesis.speak(utterance);
  };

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

    if (isCampaignSendRequest(text)) {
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

    if (isDirectDeleteRequest(text)) {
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
    if (requestedEventUpdate) {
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

    if (isTicketInventoryRequest(text)) {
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

    if (isDirectPublishRequest(text)) {
      setEventDraft(null);
      setWizardReview(false);
      setWizardStep(0);
      setBooking(null);
      setTicketTierWizard(null);
      setPublishOptions(null);
      await findDraftsToPublish();
      return;
    }

    if (/\b(book|register|reserve|buy)\b.*\b(ticket|seat|pass|event)\b|\b(ticket|seat|pass)\b.*\b(book|register|reserve|buy)\b/i.test(text)) {
      setEventDraft(null);
      setWizardReview(false);
      setWizardStep(0);
      setBooking({ stage: "event", query: "", results: [], quantity: 1, answers: {}, fieldIndex: 0 });
      setBookingError(null);
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Sure, I can help you book a ticket. Which event would you like? You can book as a guest; no organization account is needed." }]);
      return;
    }

    if (!eventDraft && /\b(create|make|add|new)\b.*\b(event|draft)\b|\b(event|draft)\b.*\b(create|make)\b/i.test(text)) {
      if (!user) {
        setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "Please sign in to your organization account before creating an event draft: /login" }]);
        return;
      }
      setEventDraft({ name: "", description: "", category: "", template: "classic", date: "", startTime: "", endTime: "", mode: "offline", venue: "", onlineLink: "", contactInfo: "" });
      setWizardStep(0);
      setWizardReview(false);
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: "I’ll collect the event details one at a time. Your progress is shown below." }]);
      return;
    }

    if (eventDraft) {
      const fields = getWizardFields(eventDraft);
      const field = fields[wizardStep];
      if (!field || wizardReview) return;
      const value = text.trim();
      let validationError = "";
      if (field === "name" && value.length < 3) validationError = "Please enter an event name with at least 3 characters.";
      if (field === "description" && value.length < 10) validationError = "Please add at least 10 characters to the description.";
      if (field === "category" && value.length < 2) validationError = "Please enter an event category.";
      if (field === "template" && !/^(classic|modern)$/i.test(value)) validationError = "Choose Classic or Modern.";
      if (field === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)))) validationError = "Enter the date in YYYY-MM-DD format.";
      if ((field === "startTime" || field === "endTime") && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) validationError = "Enter a valid 24-hour time, such as 10:00.";
      if (field === "mode" && !/^(online|offline|in person|in-person)$/i.test(value)) validationError = "Choose online or offline.";
      if (field === "venue" && value.length < 2) validationError = "Please enter the venue or address.";
      if (field === "onlineLink" && !/^https?:\/\/.+\..+/.test(value)) validationError = "Enter a valid link starting with https:// or http://.";
      const normalizedValue = field === "mode" ? (/^online$/i.test(value) ? "online" : "offline") : field === "template" ? value.toLowerCase() : value;
      const nextDraft = { ...eventDraft, [field]: normalizedValue } as EventDraft;
      if ((field === "endTime" || field === "startTime") && nextDraft.startTime && nextDraft.endTime && nextDraft.endTime <= nextDraft.startTime) validationError = "End time must be later than start time.";
      if (validationError) {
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
      const { data } = await api.post<ApiResponse<{ response: string }>>("/chatbot/chat", {
        message: text,
        pageContext: currentPageContext || pageContext,
        history: conversation.filter((item) => item.id !== "welcome").slice(-12).map(({ role, text: content }) => ({ role, text: content })),
      });
      if (!data.success || !data.data?.response) throw new Error(data.error || "Could not get a response");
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
        organizer: { name: user.name, email: user.email, phone: user.phone },
      });
      if (!data.success || !data.data?.event) throw new Error(data.error || "Could not create the event draft.");
      const event = data.data.event;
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

  const toggleVoiceInput = () => {
    setSpeechNotice("");
    if (speechRecognitionRef.current) {
      speechRecognitionRef.current.stop();
      return;
    }

    const RecognitionConstructor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!RecognitionConstructor) {
      setSpeechNotice("Voice input is unavailable in this browser. Try a current Chrome or Edge browser over HTTPS or localhost.");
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
          ? "I didn’t hear anything. Tap the microphone and try again."
          : "Voice input stopped. Please try again.";
      setSpeechNotice(notice);
      setIsRecording(false);
      speechRecognitionRef.current = null;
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
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-[70] sm:bottom-8 sm:right-9">
      <section className={`fixed inset-0 z-[70] flex flex-col overflow-hidden bg-white shadow-2xl transition duration-150 sm:inset-auto sm:bottom-[92px] sm:right-9 sm:h-[620px] sm:max-h-[calc(100vh-120px)] sm:w-[420px] sm:rounded-2xl ${open ? "pointer-events-auto scale-100 opacity-100" : "pointer-events-none scale-75 opacity-0 sm:origin-bottom-right sm:scale-50"}`} aria-label="EventCraft chatbot" aria-hidden={!open}>
        <header className="flex shrink-0 items-center justify-between bg-indigo-700 px-4 py-3 text-white sm:px-5">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center overflow-hidden rounded-full bg-white"><img src={chatbotLogo} alt="" className="h-full w-full object-cover" /></span>
            <h2 className="text-xl font-bold tracking-wide">EventCraft</h2>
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
                <div><dt className="font-medium text-slate-500">Date and time</dt><dd>{eventDraft.date} · {eventDraft.startTime}–{eventDraft.endTime}</dd></div>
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
                {booking.stage === "event" && "Which event would you like to book? Enter its name or category below."}
                {booking.stage === "eventChoice" && (booking.results.length ? `Choose the event you mean${booking.results.length === 1 ? "." : ":"}` : "No matching published events. Search again with another name.")}
                {booking.stage === "ticket" && `Choose a ticket for ${booking.selectedEvent?.event.name}.`}
                {booking.stage === "quantity" && <>How many {booking.selectedTicket?.name} tickets would you like? There are {booking.selectedTicket?.remainingSeats ?? 0} left (up to 10 per booking).{/^\d+$/.test(message.trim()) && <span className="mt-1 block text-xs font-medium text-indigo-700">Estimated total: ₹{((booking.selectedTicket?.price ?? 0) * Number(message)).toLocaleString("en-IN")}</span>}</>}
                {booking.stage === "attendee" && currentBookingField && <><span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-indigo-600">Attendee details · {booking.fieldIndex + 1} of {bookingFields.length}</span>{currentBookingField.label}{currentBookingField.required && <span className="text-rose-600"> *</span>}{!currentBookingField.required && <span className="mt-1 block text-xs text-slate-500">Optional · type “skip” to continue</span>}</>}
                {booking.stage === "otp" && `Enter the 6-digit verification code sent to ${booking.email}. ${booking.selectedTicket?.price ? "After verification, Razorpay will open for payment." : "After verification, your free ticket will be booked."}`}
                {booking.stage === "payment" && `Complete your ₹${((booking.paymentOrder?.amount ?? 0) / 100).toLocaleString("en-IN")} payment in Razorpay to confirm your ticket.`}
              </div>
              {booking.stage === "eventChoice" && <div className="space-y-2">{booking.results.map((result) => <button key={result.slug} type="button" disabled={!result.availability.isOpen || loading} onClick={() => void selectBookingEvent(result)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left transition hover:border-indigo-400 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"><span className="block text-sm font-semibold text-slate-900">{result.name}</span><span className="mt-0.5 block text-xs text-slate-500">{result.category}{result.date ? ` · ${new Date(result.date).toLocaleDateString()}` : ""}</span>{!result.availability.isOpen && <span className="mt-1 block text-xs text-rose-600">{result.availability.message}</span>}</button>)}<button type="button" onClick={() => { setBooking({ ...booking, stage: "event" }); setBookingError(null); }} className="px-1 py-1 text-xs font-medium text-indigo-700 hover:underline">Search for another event</button></div>}
              {booking.stage === "ticket" && <div className="space-y-2">{booking.selectedEvent?.tickets.map((ticket) => <button key={ticket.id} type="button" disabled={ticket.remainingSeats <= 0 || loading} onClick={() => chooseBookingTicket(ticket)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-left transition hover:border-indigo-400 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"><span><span className="block text-sm font-semibold text-slate-900">{ticket.name} <span className="font-normal text-slate-500">{ticket.price > 0 ? `· ₹${ticket.price.toLocaleString("en-IN")}` : "· Free"}</span></span><span className="mt-0.5 block text-xs text-slate-500">{ticket.remainingSeats} left{ticket.description ? ` · ${ticket.description}` : ""}</span></span><span className="text-indigo-600">›</span></button>)}</div>}
              {booking.stage === "attendee" && (currentBookingField?.options?.length ?? 0) > 0 && <div className="mb-2 flex flex-wrap gap-1.5">{currentBookingField?.options?.map((option) => <button key={option} type="button" onClick={() => setMessage((current) => currentBookingField?.type === "checkbox" ? current ? `${current}, ${option}` : option : option)} className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100">{option}</button>)}</div>}
              {booking.stage === "otp" && <button type="button" disabled={loading || bookingCooldown > 0} onClick={() => void resendBookingOtp()} className="mt-2 text-xs font-medium text-indigo-700 disabled:text-slate-400">{bookingCooldown > 0 ? `Resend code in ${bookingCooldown}s` : "Resend verification code"}</button>}
              {booking.stage === "payment" && <button type="button" disabled={loading} onClick={() => void retryBookingPayment()} className="mt-1 w-full rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60">{loading ? "Opening checkout…" : "Open Razorpay checkout"}</button>}
              {bookingError && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">{bookingError}</p>}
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
          {!wizardReview && !publishOptions && !deleteOptions && !pendingDeletion && !pendingEventUpdate && !campaignOptions && !pendingCampaignSend && (!booking || ["event", "quantity", "attendee", "otp"].includes(booking.stage)) && <form onSubmit={sendMessage} className="relative flex min-w-0 items-end rounded-[24px] border border-indigo-200 bg-white shadow-sm transition focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-100">
              <textarea ref={inputRef} value={message} onChange={(event) => { setMessage((booking?.stage === "otp" ? event.target.value.replace(/\D/g, "").slice(0, 6) : event.target.value)); if (voiceAutoSendTimeoutRef.current !== null) { window.clearTimeout(voiceAutoSendTimeoutRef.current); voiceAutoSendTimeoutRef.current = null; if (voiceCountdownIntervalRef.current !== null) window.clearInterval(voiceCountdownIntervalRef.current); voiceCountdownIntervalRef.current = null; setVoiceSendCountdown(0); voiceAutoSpeakNextRef.current = false; autoVoiceSubmitRef.current = false; setSpeechNotice("Message edited. Press send when you’re ready."); } }} onKeyDown={onInputKeyDown} required rows={1} maxLength={booking?.stage === "otp" ? 6 : 2000} placeholder={ticketTierWizard ? ["Ticket category name", "Number of seats", "Price in INR"][ticketTierWizard.step] : booking?.stage === "otp" ? "6-digit code" : booking?.stage === "quantity" ? "Number of tickets" : currentBookingField ? currentBookingField.placeholder || `Enter ${currentBookingField.label}` : currentWizardField ? wizardQuestions[currentWizardField].placeholder : "Ask EventCraft…"} className="max-h-[180px] min-h-[48px] min-w-0 flex-1 resize-none rounded-[inherit] border-0 bg-transparent px-4 py-3 text-[0.95rem] leading-6 outline-none placeholder:text-slate-400" aria-label={ticketTierWizard ? "Ticket category detail" : currentBookingField?.label || (currentWizardField ? wizardQuestions[currentWizardField].title : "Message to EventCraft assistant")} />
              <div className="flex h-[47px] items-center gap-1 pr-2">
                <HoverTooltip text={isRecording ? "Stop listening" : "Speak your message"}>
                  <button type="button" onClick={toggleVoiceInput} disabled={loading} className={`grid h-9 w-9 place-items-center rounded-full transition ${isRecording ? "animate-pulse bg-rose-50 text-rose-600" : "text-indigo-500 hover:bg-indigo-50"} disabled:opacity-50`} aria-label={isRecording ? "Stop voice input" : "Start voice input"}>{isRecording ? <MicOff size={19} /> : <Mic size={19} />}</button>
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
