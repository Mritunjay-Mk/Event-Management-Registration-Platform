import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Loader2, MailCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface OtpVerificationPanelProps {
  email: string;
  title?: string;
  description?: string;
  submitLabel?: string;
  backLabel?: string;
  initialCooldownSeconds?: number;
  isSubmitting?: boolean;
  isResending?: boolean;
  errorMessage?: string | null;
  onVerify: (otp: string) => void | Promise<void>;
  onResend: () => Promise<number | void>;
  onBack?: () => void;
}

export function OtpVerificationPanel({
  email,
  title = "Check your email for an OTP",
  description,
  submitLabel = "Verify OTP",
  backLabel = "Edit details",
  initialCooldownSeconds = 60,
  isSubmitting = false,
  isResending = false,
  errorMessage = null,
  onVerify,
  onResend,
  onBack,
}: OtpVerificationPanelProps) {
  const [otp, setOtp] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(initialCooldownSeconds);

  useEffect(() => {
    setCooldown(initialCooldownSeconds);
  }, [email, initialCooldownSeconds]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = otp.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setLocalError("Please enter the 6-digit verification code.");
      return;
    }
    setLocalError(null);
    await onVerify(cleaned);
  };

  const handleResendClick = async () => {
    setLocalError(null);
    try {
      const nextCooldown = await onResend();
      setCooldown(typeof nextCooldown === "number" ? nextCooldown : 60);
    } catch {
      // Error surfaced via caller/toast
    }
  };

  const displayedError = localError || errorMessage;

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="flex items-start gap-3 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-slate-700">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white text-primary shadow-xs">
          <MailCheck className="h-4 w-4" />
        </div>
        <div className="min-w-0 space-y-0.5">
          <p className="font-semibold text-slate-900">{title}</p>
          <p className="leading-relaxed text-slate-600">
            {description ?? (
              <>
                We sent a 6-digit verification code via Resend to{" "}
                <span className="font-semibold text-slate-900">{email}</span>.
              </>
            )}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="otp-code-input">6-Digit Verification Code</Label>
        <Input
          id="otp-code-input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={otp}
          onChange={(e) => {
            const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 6);
            setOtp(digitsOnly);
            if (localError) setLocalError(null);
          }}
          placeholder="000000"
          aria-invalid={Boolean(displayedError)}
          className="h-11 bg-white text-center font-mono text-lg font-semibold tracking-[0.35em] text-slate-900"
        />
        {displayedError && (
          <p className="text-xs text-destructive">{displayedError}</p>
        )}
      </div>

      <Button
        type="submit"
        className="w-full"
        disabled={isSubmitting || isResending}
      >
        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
        {isSubmitting ? "Verifying..." : submitLabel}
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
        {onBack ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            disabled={isSubmitting}
            className="px-2 opacity-80 hover:opacity-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backLabel}
          </Button>
        ) : (
          <span />
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={cooldown > 0 || isResending || isSubmitting}
          onClick={() => void handleResendClick()}
          className="px-2 text-primary hover:text-primary"
        >
          {isResending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
        </Button>
      </div>
    </form>
  );
}
