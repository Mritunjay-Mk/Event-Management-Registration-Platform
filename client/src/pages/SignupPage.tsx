import { useEffect, useState, type ChangeEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  CalendarDays,
  Eye,
  EyeOff,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { signupSchema, type SignupInput } from "@ems/shared";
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
import { Textarea } from "@/components/ui/textarea";
import { useSendSignupOtp, useSignup } from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/api";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_LOGO_SIZE = 2 * 1024 * 1024;

export default function SignupPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [pendingSignup, setPendingSignup] = useState<SignupInput | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(60);
  const [otpError, setOtpError] = useState<string | null>(null);
  const navigate = useNavigate();
  const sendOtpMutation = useSendSignupOtp();
  const signupMutation = useSignup();

  useEffect(() => {
    return () => {
      if (logoPreview) {
        URL.revokeObjectURL(logoPreview);
      }
    };
  }, [logoPreview]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      password: "",
      description: "",
    },
  });

  const handleLogoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.error("Please upload a JPG, PNG, or WebP image.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_LOGO_SIZE) {
      toast.error("Logo must be 2MB or smaller.");
      event.target.value = "";
      return;
    }

    if (logoPreview) {
      URL.revokeObjectURL(logoPreview);
    }

    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const clearLogo = () => {
    if (logoPreview) {
      URL.revokeObjectURL(logoPreview);
    }
    setLogoFile(null);
    setLogoPreview(null);
  };

  const onSubmit = async (values: SignupInput) => {
    setOtpError(null);
    try {
      const issued = await sendOtpMutation.mutateAsync({
        name: values.name,
        email: values.email,
      });
      setCooldownSeconds(issued.resendCooldownSeconds);
      setPendingSignup(values);
    } catch {
      // Error toast handled in useSendSignupOtp
    }
  };

  const handleVerifySignupOtp = async (otp: string) => {
    if (!pendingSignup) return;
    setOtpError(null);
    try {
      await signupMutation.mutateAsync({
        values: { ...pendingSignup, otp },
        logoFile,
      });
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setOtpError(
        getErrorMessage(error, "Verification failed. Please check the OTP code.")
      );
    }
  };

  const handleResendSignupOtp = async (): Promise<number> => {
    if (!pendingSignup) return 60;
    setOtpError(null);
    const issued = await sendOtpMutation.mutateAsync({
      name: pendingSignup.name,
      email: pendingSignup.email,
    });
    return issued.resendCooldownSeconds;
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <AuthHeroPanel
        badge="Free for Organizers"
        headline="Your event pages, forms, and CRM in"
        accentWord="minutes."
        subheadline="Create your organization profile to publish no-code landing pages, collect free registrations, and grow your community contact list."
      />

      <main className="flex flex-col justify-center bg-slate-50/70 px-6 py-10 sm:px-10">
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
              <CardTitle className="text-2xl font-semibold tracking-tight">
                {pendingSignup
                  ? "Verify your organization email"
                  : "Create organization account"}
              </CardTitle>
              <CardDescription>
                {pendingSignup
                  ? "Enter the 6-digit OTP sent via Resend to activate your workspace."
                  : "Set up your organization profile to start creating events."}
              </CardDescription>
            </CardHeader>

            <CardContent>
              {pendingSignup && (
                <OtpVerificationPanel
                  email={pendingSignup.email}
                  title="Email verification required"
                  submitLabel="Verify & Create Account"
                  backLabel="Edit details"
                  initialCooldownSeconds={cooldownSeconds}
                  isSubmitting={signupMutation.isPending}
                  isResending={sendOtpMutation.isPending}
                  errorMessage={otpError}
                  onVerify={handleVerifySignupOtp}
                  onResend={handleResendSignupOtp}
                  onBack={() => {
                    setOtpError(null);
                    setPendingSignup(null);
                  }}
                />
              )}

              <form
                onSubmit={handleSubmit(onSubmit)}
                className={pendingSignup ? "hidden" : "space-y-4"}
                noValidate
              >
                <div className="space-y-1.5">
                  <Label htmlFor="logo">Organization Logo (optional)</Label>
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white text-slate-400">
                      {logoPreview ? (
                        <img
                          src={logoPreview}
                          alt="Organization logo preview"
                          width={56}
                          height={56}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Building2 className="h-6 w-6" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Label
                        htmlFor="logo"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {logoFile ? "Change Logo" : "Upload Logo"}
                      </Label>
                      {logoFile && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={clearLogo}
                          className="h-7 px-2 text-xs text-slate-500"
                        >
                          <X className="h-3.5 w-3.5" />
                          Remove
                        </Button>
                      )}
                      <p className="w-full text-[11px] text-slate-500">
                        JPG, PNG, or WebP up to 2MB
                      </p>
                    </div>
                    <input
                      id="logo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleLogoChange}
                      className="sr-only"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="name">Organization Name</Label>
                  <Input
                    id="name"
                    placeholder="Acme Developer Community"
                    aria-invalid={Boolean(errors.name)}
                    {...register("name")}
                  />
                  {errors.name && (
                    <p className="text-xs text-destructive">{errors.name.message}</p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="hello@acme.org"
                      aria-invalid={Boolean(errors.email)}
                      {...register("email")}
                    />
                    {errors.email && (
                      <p className="text-xs text-destructive">{errors.email.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Phone</Label>
                    <Input
                      id="phone"
                      type="tel"
                      autoComplete="tel"
                      placeholder="+91 98765 43210"
                      aria-invalid={Boolean(errors.phone)}
                      {...register("phone")}
                    />
                    {errors.phone && (
                      <p className="text-xs text-destructive">{errors.phone.message}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      className="pr-10"
                      aria-invalid={Boolean(errors.password)}
                      {...register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="text-xs text-destructive">{errors.password.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="description">Description (optional)</Label>
                  <Textarea
                    id="description"
                    rows={3}
                    placeholder="Tell attendees briefly what your organization hosts..."
                    aria-invalid={Boolean(errors.description)}
                    {...register("description")}
                  />
                  {errors.description && (
                    <p className="text-xs text-destructive">
                      {errors.description.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={sendOtpMutation.isPending || signupMutation.isPending}
                >
                  {(sendOtpMutation.isPending || signupMutation.isPending) && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {sendOtpMutation.isPending
                    ? "Sending verification OTP..."
                    : "Send Verification OTP & Continue"}
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-slate-600">
                Already registered?{" "}
                <Link
                  to="/login"
                  className="font-medium text-primary hover:underline"
                >
                  Sign in
                </Link>
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
