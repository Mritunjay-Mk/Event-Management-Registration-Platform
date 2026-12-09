import { useState, type FormEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CalendarDays, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { z } from "zod";
import {
  forgotPasswordRequestSchema,
  type ForgotPasswordRequestInput,
} from "@ems/shared";
import { AuthHeroPanel } from "@/components/animations/AuthHeroPanel";
import { OtpVerificationPanel } from "@/components/auth/OtpVerificationPanel";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useForgotPassword,
  useResetPassword,
  useVerifyResetOtp,
} from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/api";

const newPasswordFormSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(100, "Password is too long"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type NewPasswordFormInput = z.infer<typeof newPasswordFormSchema>;

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<"email" | "otp" | "reset">("email");
  const [targetEmail, setTargetEmail] = useState("");
  const [verifiedOtp, setVerifiedOtp] = useState("");
  const [cooldownSeconds, setCooldownSeconds] = useState(60);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [showNewPassword, setShowNewPassword] = useState(false);

  const forgotPasswordMutation = useForgotPassword();
  const verifyOtpMutation = useVerifyResetOtp();
  const resetPasswordMutation = useResetPassword();

  const emailForm = useForm<ForgotPasswordRequestInput>({
    resolver: zodResolver(forgotPasswordRequestSchema),
    defaultValues: { email: "" },
  });

  const passwordForm = useForm<NewPasswordFormInput>({
    resolver: zodResolver(newPasswordFormSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const handleRequestOtp = async (values: ForgotPasswordRequestInput) => {
    setOtpError(null);
    try {
      const issued = await forgotPasswordMutation.mutateAsync(values);
      setTargetEmail(issued.email);
      setCooldownSeconds(issued.resendCooldownSeconds);
      toast.success(
        issued.message ||
          "If an organization account exists, an OTP has been sent."
      );
      setStep("otp");
    } catch {
      // Toast handled in hook
    }
  };

  const handleVerifyOtp = async (otp: string) => {
    setOtpError(null);
    try {
      await verifyOtpMutation.mutateAsync({ email: targetEmail, otp });
      setVerifiedOtp(otp);
      toast.success("OTP verified. Enter your new password.");
      setStep("reset");
    } catch (error) {
      setOtpError(getErrorMessage(error, "Invalid or expired OTP"));
    }
  };

  const handleResendOtp = async (): Promise<number> => {
    setOtpError(null);
    const issued = await forgotPasswordMutation.mutateAsync({
      email: targetEmail,
    });
    toast.success("A new reset OTP has been sent if the account exists.");
    return issued.resendCooldownSeconds;
  };

  const handleResetSubmit = async (values: NewPasswordFormInput) => {
    try {
      await resetPasswordMutation.mutateAsync({
        email: targetEmail,
        otp: verifiedOtp,
        newPassword: values.newPassword,
      });
      navigate("/login", { replace: true });
    } catch {
      // Error toast handled in hook
    }
  };

  const handleEmailFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    void emailForm.handleSubmit(handleRequestOtp)(e);
  };

  const handlePasswordFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    void passwordForm.handleSubmit(handleResetSubmit)(e);
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <AuthHeroPanel
        badge="Account Recovery"
        headline="Recover access to your"
        accentWord="workspace."
        subheadline="Verify your registered organization email with a one-time passcode and set a strong new password in seconds."
      />

      <main className="flex flex-col justify-center bg-slate-50/70 px-6 py-12 sm:px-10">
        <div className="mx-auto w-full max-w-md space-y-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 lg:hidden"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <CalendarDays className="h-4 w-4" />
            </span>
            EventCraft
          </Link>

          <Card className="shadow-sm">
            <CardHeader className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {step === "email"
                    ? "Step 1 of 3 · Identify Account"
                    : step === "otp"
                      ? "Step 2 of 3 · Verify OTP"
                      : "Step 3 of 3 · New Password"}
                </span>
              </div>
              <CardTitle className="text-2xl font-semibold tracking-tight">
                {step === "email"
                  ? "Forgot your password?"
                  : step === "otp"
                    ? "Verify reset OTP"
                    : "Choose a new password"}
              </CardTitle>
              <CardDescription>
                {step === "email"
                  ? "Enter your organization email and we will send a 6-digit OTP via Resend."
                  : step === "otp"
                    ? "Enter the 6-digit code sent to your inbox to continue."
                    : `Create a new password for ${targetEmail}.`}
              </CardDescription>
            </CardHeader>

            <CardContent>
              {step === "email" && (
                <form
                  onSubmit={handleEmailFormSubmit}
                  className="space-y-4"
                  noValidate
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="forgot-email">Organization Email</Label>
                    <Input
                      id="forgot-email"
                      type="email"
                      autoComplete="email"
                      placeholder="team@organization.org"
                      aria-invalid={Boolean(emailForm.formState.errors.email)}
                      {...emailForm.register("email")}
                    />
                    {emailForm.formState.errors.email && (
                      <p className="text-xs text-destructive">
                        {emailForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={forgotPasswordMutation.isPending}
                  >
                    {forgotPasswordMutation.isPending && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    {forgotPasswordMutation.isPending
                      ? "Sending OTP..."
                      : "Send Verification OTP"}
                  </Button>
                </form>
              )}

              {step === "otp" && (
                <OtpVerificationPanel
                  email={targetEmail}
                  title="Reset verification code sent"
                  submitLabel="Verify Code"
                  backLabel="Use different email"
                  initialCooldownSeconds={cooldownSeconds}
                  isSubmitting={verifyOtpMutation.isPending}
                  isResending={forgotPasswordMutation.isPending}
                  errorMessage={otpError}
                  onVerify={handleVerifyOtp}
                  onResend={handleResendOtp}
                  onBack={() => {
                    setOtpError(null);
                    setStep("email");
                  }}
                />
              )}

              {step === "reset" && (
                <form
                  onSubmit={handlePasswordFormSubmit}
                  className="space-y-4"
                  noValidate
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="new-password">New Password</Label>
                    <div className="relative">
                      <Input
                        id="new-password"
                        type={showNewPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="At least 8 characters"
                        className="pr-10"
                        aria-invalid={Boolean(
                          passwordForm.formState.errors.newPassword
                        )}
                        {...passwordForm.register("newPassword")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label={
                          showNewPassword ? "Hide password" : "Show password"
                        }
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {passwordForm.formState.errors.newPassword && (
                      <p className="text-xs text-destructive">
                        {passwordForm.formState.errors.newPassword.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirm-password">Confirm Password</Label>
                    <Input
                      id="confirm-password"
                      type={showNewPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Re-enter your new password"
                      aria-invalid={Boolean(
                        passwordForm.formState.errors.confirmPassword
                      )}
                      {...passwordForm.register("confirmPassword")}
                    />
                    {passwordForm.formState.errors.confirmPassword && (
                      <p className="text-xs text-destructive">
                        {passwordForm.formState.errors.confirmPassword.message}
                      </p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={resetPasswordMutation.isPending}
                  >
                    {resetPasswordMutation.isPending && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    {resetPasswordMutation.isPending
                      ? "Updating password..."
                      : "Reset Password"}
                  </Button>
                </form>
              )}

              <div className="mt-6 text-center text-sm text-slate-600">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Sign in
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
