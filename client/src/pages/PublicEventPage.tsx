import { useState } from "react";
import { ArrowLeft, CalendarX2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { OtpVerificationPanel } from "@/components/auth/OtpVerificationPanel";
import { EventLandingPage } from "@/components/landing/EventLandingPage";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createPublicPaymentOrder,
  usePublicEvent,
  useRegisterForEvent,
  useSendRegistrationOtp,
} from "@/hooks/usePublicEvent";
import { getErrorMessage } from "@/lib/api";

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

function PublicEventSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-10">
      <Skeleton className="h-64 w-full rounded-2xl" />
      <div className="space-y-3">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-5 w-1/3" />
      </div>
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
        <div className="lg:col-span-5">
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export default function PublicEventPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { data, isLoading, isError } = usePublicEvent(slug);
  const sendOtpMutation = useSendRegistrationOtp(slug || "");
  const registerMutation = useRegisterForEvent(slug || "");
  const [registrationError, setRegistrationError] = useState<string | null>(
    null
  );
  const [otpError, setOtpError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(60);
  const [checkoutPending, setCheckoutPending] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<{
    ticketCategoryId: string;
    quantity: number;
    answers: Record<string, unknown>;
    email: string;
    idempotencyKey: string;
  } | null>(null);

  if (isLoading) {
    return <PublicEventSkeleton />;
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-200/70 text-slate-500">
          <CalendarX2 className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">
          Event not found
        </h1>
        <p className="mt-2 max-w-md text-sm text-slate-600">
          This event may be unpublished, cancelled, or the link may be incorrect.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </Button>
      </div>
    );
  }

  const handleRegisterSubmit = async (payload: {
    ticketCategoryId?: string;
    quantity: number;
    answers: Record<string, unknown>;
  }) => {
    if (!slug || !payload.ticketCategoryId) {
      const msg = "Please select a ticket category";
      setRegistrationError(msg);
      toast.error(msg);
      return;
    }

    const email = String(payload.answers.email ?? "")
      .trim()
      .toLowerCase();

    setRegistrationError(null);
    setOtpError(null);
    try {
      const issued = await sendOtpMutation.mutateAsync({
        ticketCategoryId: payload.ticketCategoryId,
        quantity: payload.quantity,
        answers: payload.answers,
      });
      setCooldownSeconds(issued.resendCooldownSeconds);
      setPendingPayload({
        ticketCategoryId: payload.ticketCategoryId,
        quantity: payload.quantity,
        answers: payload.answers,
        email: issued.email || email,
        idempotencyKey: crypto.randomUUID(),
      });
      toast.success(`Verification OTP sent to ${issued.email || email}`);
    } catch (error) {
      const msg = getErrorMessage(
        error,
        "Could not send verification OTP. Please check your details and try again."
      );
      setRegistrationError(msg);
      toast.error(msg);
    }
  };

  const handleVerifyRegistrationOtp = async (otp: string) => {
    if (!slug || !pendingPayload) return;
    setOtpError(null);
    setCheckoutPending(true);
    try {
      const ticket = data.tickets.find((item) => item.id === pendingPayload.ticketCategoryId);
      if (ticket && ticket.price > 0) {
        const orderResponse = await createPublicPaymentOrder(slug, {
          ticketCategoryId: pendingPayload.ticketCategoryId,
          quantity: pendingPayload.quantity,
          answers: pendingPayload.answers,
          otp,
          idempotencyKey: pendingPayload.idempotencyKey,
        });
        const orderData = orderResponse.data;
        if (!orderData.success || !orderData.data) throw new Error(orderData.error || "Could not start payment");
        await loadRazorpay();
        if (!window.Razorpay) throw new Error("Razorpay checkout is unavailable");
        const { orderId, amount, currency, keyId } = orderData.data;
        new window.Razorpay({
          key: keyId,
          amount,
          currency,
          order_id: orderId,
          name: data.event.name,
          description: `${ticket.name} ticket`,
          prefill: { email: pendingPayload.email },
          handler: async (payment: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
            setCheckoutPending(false);
            try {
              const confirmation = await registerMutation.mutateAsync({
                ticketCategoryId: pendingPayload.ticketCategoryId,
                quantity: pendingPayload.quantity,
                answers: pendingPayload.answers,
                otp,
                razorpayOrderId: payment.razorpay_order_id,
                razorpayPaymentId: payment.razorpay_payment_id,
                razorpaySignature: payment.razorpay_signature,
              });
              toast.success("Payment verified and registration confirmed!");
              navigate(`/event/${slug}/confirmation/${confirmation.registrationId}`, { state: { confirmation } });
            } catch (error) {
              const msg = getErrorMessage(error, "Payment verification failed. Contact the event organizer with your payment ID.");
              setOtpError(msg);
              toast.error(msg);
            }
          },
          modal: { ondismiss: () => { setCheckoutPending(false); setOtpError("Payment was not completed. You can retry with the same verification code."); } },
          theme: { color: "#4f46e5" },
        }).open();
        return;
      }

      const confirmation = await registerMutation.mutateAsync({
        ticketCategoryId: pendingPayload.ticketCategoryId,
        quantity: pendingPayload.quantity,
        answers: pendingPayload.answers,
        otp,
      });
      toast.success("Registration confirmed!");
      navigate(`/event/${slug}/confirmation/${confirmation.registrationId}`, {
        state: { confirmation },
      });
    } catch (error) {
      setCheckoutPending(false);
      const msg = getErrorMessage(
        error,
        "Could not verify OTP. Please try again."
      );
      setOtpError(msg);
      toast.error(msg);
    }
  };

  const handleResendRegistrationOtp = async (): Promise<number> => {
    if (!pendingPayload) return 60;
    setOtpError(null);
    try {
      const issued = await sendOtpMutation.mutateAsync({
        ticketCategoryId: pendingPayload.ticketCategoryId,
        quantity: pendingPayload.quantity,
        answers: pendingPayload.answers,
      });
      toast.success(`New verification OTP sent to ${issued.email}`);
      return issued.resendCooldownSeconds;
    } catch (error) {
      const msg = getErrorMessage(error, "Could not resend OTP.");
      setOtpError(msg);
      toast.error(msg);
      throw error;
    }
  };

  return (
    <EventLandingPage
      event={data.event}
      tickets={data.tickets}
      mode="public"
      isSubmitting={sendOtpMutation.isPending}
      registrationError={registrationError}
      onRegisterSubmit={handleRegisterSubmit}
      otpStep={
        pendingPayload ? (
          <OtpVerificationPanel
            email={pendingPayload.email}
            title="Verify your email to claim ticket"
            submitLabel={
              (data.tickets.find((ticket) => ticket.id === pendingPayload.ticketCategoryId)?.price ?? 0) > 0
                ? "Continue to payment"
                : "Verify & register"
            }
            backLabel="Edit details"
            initialCooldownSeconds={cooldownSeconds}
            isSubmitting={registerMutation.isPending || checkoutPending}
            isResending={sendOtpMutation.isPending}
            errorMessage={otpError}
            onVerify={handleVerifyRegistrationOtp}
            onResend={handleResendRegistrationOtp}
            onBack={() => {
              setOtpError(null);
              setPendingPayload(null);
            }}
          />
        ) : null
      }
    />
  );
}
