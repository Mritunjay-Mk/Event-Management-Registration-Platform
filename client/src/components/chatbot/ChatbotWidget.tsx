import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Bot, ChevronDown, Paperclip, Smile, X, Check } from "lucide-react";
import { Link } from "react-router-dom";
import { buildDynamicRegistrationSchema, type ApiResponse, type EventDto, type EventListItemDto, type EventsListResponse, type OtpIssuedResponse, type PublicEventResponse, type PublicEventSearchItemDto, type RegistrationConfirmationDto, type TicketCategoryDto } from "@ems/shared";
import { DASHBOARD_STATS_KEY } from "@/hooks/useDashboard";
import { api, getErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import chatbotLogo from "./chatbotlogo.png";

type ChatMessage = { id: string; role: "user" | "assistant"; text: string; error?: boolean; attachment?: { name: string; preview: string } };
const emojis = ["😀", "😊", "👍", "🙏", "🔥", "💡", "📚", "✅"];
const welcome: ChatMessage = { id: "welcome", role: "assistant", text: "Hey there\nHow can I help you today?" };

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

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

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
  const parts = text.split(/(\/(?:event\/[a-z0-9-]+(?:\/confirmation\/[a-z0-9-]+)?|dashboard\/events\/[a-f0-9]+\/wizard|login))/gi);
  return <>{parts.map((part, index) => /^\/(?:event\/[a-z0-9-]+(?:\/confirmation\/[a-z0-9-]+)?|dashboard\/events\/[a-f0-9]+\/wizard|login)$/i.test(part)
    ? <Link key={`${part}-${index}`} to={part} className="font-semibold text-indigo-700 underline">{part.includes("/confirmation/") ? "View booking confirmation" : part.startsWith("/event/") ? "Open event registration" : part === "/login" ? "Sign in" : "Open event draft"}</Link>
    : <span key={index}>{part}</span>)}</>;
}

export function ChatbotWidget() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([welcome]);
  const [message, setMessage] = useState("");
  const [attachment, setAttachment] = useState<ChatMessage["attachment"]>();
  const [emojiOpen, setEmojiOpen] = useState(false);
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
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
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
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading, open, booking, bookingError]);

  useEffect(() => {
    if (bookingCooldown <= 0) return;
    const timer = window.setTimeout(() => setBookingCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [bookingCooldown]);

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

  useEffect(() => {
    if (!inputRef.current) return;
    inputRef.current.style.height = "47px";
    inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 180)}px`;
  }, [message]);

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();
    const text = message.trim();
    if (!text || loading) return;
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", text, attachment };
    const conversation = [...messages, userMessage];
    setMessages(conversation);
    setMessage("");
    setAttachment(undefined);
    setEmojiOpen(false);

    if (booking) {
      await advanceBooking(text);
      return;
    }
    if (ticketTierWizard) {
      await advanceTicketTier(text);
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
      const { data } = await api.post<ApiResponse<{ response: string }>>("/chatbot/chat", {
        message: text,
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

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", error: true, text: "Choose an image smaller than 5 MB." }]);
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setAttachment({ name: file.name, preview: String(reader.result) });
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && window.innerWidth > 768) {
      event.preventDefault();
      void sendMessage(event);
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
          {messages.map((item) => item.role === "user" ? (
            <div key={item.id} className="flex flex-col items-end gap-2">
              <p className="max-w-[75%] whitespace-pre-wrap rounded-[13px] rounded-br-[3px] bg-indigo-700 px-4 py-3 text-[0.95rem] leading-6 text-white">{item.text}</p>
              {item.attachment && <img src={item.attachment.preview} alt={item.attachment.name} className="max-h-40 w-1/2 rounded-xl object-cover" />}
            </div>
          ) : (
            <div key={item.id} className="flex items-end gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-indigo-700"><img src={chatbotLogo} alt="" className="h-full w-full object-cover" /></span>
              <div className={`max-w-[75%] whitespace-pre-wrap rounded-[13px] rounded-bl-[3px] px-4 py-3 text-[0.95rem] leading-6 ${item.error ? "bg-rose-50 text-rose-600" : "bg-indigo-50 text-slate-900"}`}>
                <MessageText text={item.text} />
              </div>
            </div>
          ))}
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
          {attachment && <div className="mb-2 flex items-center justify-between rounded-xl bg-indigo-50 px-3 py-2 text-sm font-semibold text-slate-600"><span className="truncate">{attachment.name}</span><button type="button" onClick={() => setAttachment(undefined)} className="grid h-7 w-7 place-items-center rounded-full text-rose-600 hover:bg-white" aria-label="Remove attachment"><X size={16} /></button></div>}
          {!wizardReview && !publishOptions && (!booking || ["event", "quantity", "attendee", "otp"].includes(booking.stage)) && <form onSubmit={sendMessage} className="relative flex items-end rounded-[32px] bg-white shadow-sm outline outline-1 outline-indigo-200 focus-within:outline-2 focus-within:outline-indigo-700">
              {emojiOpen && <div className="absolute bottom-14 right-8 grid grid-cols-4 gap-1 rounded-2xl border bg-white p-2 shadow-lg">{emojis.map((emoji) => <button key={emoji} type="button" onClick={() => { setMessage((value) => value + emoji); setEmojiOpen(false); inputRef.current?.focus(); }} className="grid h-9 w-9 place-items-center rounded-xl hover:bg-indigo-50">{emoji}</button>)}</div>}
              <textarea ref={inputRef} value={message} onChange={(event) => setMessage((booking?.stage === "otp" ? event.target.value.replace(/\D/g, "").slice(0, 6) : event.target.value))} onKeyDown={onInputKeyDown} required rows={1} maxLength={booking?.stage === "otp" ? 6 : 2000} placeholder={ticketTierWizard ? ["Ticket category name", "Number of seats", "Price in INR"][ticketTierWizard.step] : booking?.stage === "otp" ? "6-digit code" : booking?.stage === "quantity" ? "Number of tickets" : currentBookingField ? currentBookingField.placeholder || `Enter ${currentBookingField.label}` : currentWizardField ? wizardQuestions[currentWizardField].placeholder : "Message..."} className="max-h-[180px] min-h-[47px] flex-1 resize-none rounded-[inherit] border-0 bg-transparent py-3.5 pl-4 text-[0.95rem] outline-none placeholder:text-slate-400" aria-label={ticketTierWizard ? "Ticket category detail" : currentBookingField?.label || (currentWizardField ? wizardQuestions[currentWizardField].title : "Message to EventCraft assistant")} />
              <div className="flex h-[47px] items-center gap-1 pr-2">
                {!eventDraft && !booking && !ticketTierWizard && <><button type="button" onClick={() => setEmojiOpen((value) => !value)} className="grid h-9 w-9 place-items-center rounded-full text-indigo-500 hover:bg-indigo-50" aria-label="Pick emoji"><Smile size={19} /></button><button type="button" onClick={() => fileRef.current?.click()} className="grid h-9 w-9 place-items-center rounded-full text-indigo-500 hover:bg-indigo-50" aria-label="Attach image"><Paperclip size={19} /></button><input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={onFileChange} hidden /></>}
                {canSend && <button type="submit" className="grid h-9 w-9 place-items-center rounded-full bg-indigo-700 text-white hover:bg-indigo-800" aria-label={eventDraft ? "Save and continue" : "Send message"}><ArrowUp size={19} /></button>}
              </div>
            </form>}
        </footer>
      </section>
      <button type="button" onClick={() => setOpen((value) => !value)} className={`grid h-14 w-14 place-items-center overflow-hidden rounded-full bg-indigo-700 text-white shadow-lg transition hover:bg-indigo-800 ${open ? "rotate-90" : ""}`} aria-label={open ? "Close chatbot" : "Open chatbot"}>
        {open ? <X size={24} /> : <img src={chatbotLogo} alt="Open EventCraft assistant" className="h-full w-full object-cover" />}
      </button>
    </div>
  );
}
