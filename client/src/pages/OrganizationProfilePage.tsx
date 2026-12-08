import { useEffect, useState, type ChangeEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Mail,
  Save,
  Shield,
  Upload,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import {
  getOptimizedImageUrl,
  updateOrganizationProfileSchema,
  type UpdateOrganizationProfileInput,
} from "@ems/shared";
import { Badge } from "@/components/ui/badge";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuthMe, useUpdateProfile } from "@/hooks/useAuth";
import { formatIstDateTime } from "@/lib/date";
import { useAuthStore } from "@/stores/authStore";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export default function OrganizationProfilePage() {
  const storeUser = useAuthStore((state) => state.user);
  const { data: queryUser, isLoading } = useAuthMe();
  const user = storeUser ?? queryUser ?? null;
  const updateProfileMutation = useUpdateProfile();

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<UpdateOrganizationProfileInput>({
    resolver: zodResolver(updateOrganizationProfileSchema),
    defaultValues: {
      name: user?.name ?? "",
      phone: user?.phone ?? "",
      description: user?.description ?? "",
    },
  });

  useEffect(() => {
    if (!user) return;
    reset({
      name: user.name,
      phone: user.phone,
      description: user.description ?? "",
    });
  }, [user, reset]);

  useEffect(() => {
    if (!logoFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  const handleLogoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      toast.error("Only JPG, PNG, and WebP images are allowed");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      toast.error("Logo image must be 2MB or less");
      return;
    }

    setLogoFile(file);
  };

  const onSubmit = async (values: UpdateOrganizationProfileInput) => {
    try {
      await updateProfileMutation.mutateAsync({
        values,
        logoFile,
      });
      setLogoFile(null);
    } catch {
      // Error toast handled in hook
    }
  };

  if (isLoading && !user) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl lg:col-span-2" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Card className="mx-auto max-w-md shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Organization session unavailable</CardTitle>
          <CardDescription>
            Please sign in again to manage your organization profile.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild size="sm">
            <Link to="/login">Go to Sign In</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const displayedLogo =
    previewUrl || (user.logoUrl ? getOptimizedImageUrl(user.logoUrl, 256) : "");

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
          Organization Profile
        </h2>
        <p className="text-sm text-slate-600">
          Manage your organization details, contact phone, description, and brand
          logo.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="shadow-sm lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">Organization Identity</CardTitle>
            <CardDescription>
              Displayed across your workspace and organizer account.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-col items-center gap-3 rounded-xl border bg-slate-50/70 p-6 text-center">
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border bg-white shadow-sm">
                {displayedLogo ? (
                  <img
                    src={displayedLogo}
                    alt={user.name}
                    width={96}
                    height={96}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Building2 className="h-10 w-10 text-primary" />
                )}
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {user.name}
                </p>
                <p className="text-xs text-slate-500">{user.email}</p>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5" />
                {logoFile ? "Change Selected Logo" : "Upload New Logo"}
                <input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  onChange={handleLogoChange}
                  className="sr-only"
                />
              </label>
              <p className="text-[11px] text-slate-400">
                JPG, PNG, or WebP up to 2MB
              </p>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Shield className="h-3.5 w-3.5" />
                  Account Role
                </span>
                <Badge variant="secondary" className="uppercase">
                  {user.role}
                </Badge>
              </div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Status
                </span>
                <Badge
                  variant="outline"
                  className={
                    user.isActive
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-red-200 bg-red-50 text-red-700"
                  }
                >
                  {user.isActive ? "Active" : "Inactive"}
                </Badge>
              </div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <CalendarDays className="h-3.5 w-3.5" />
                  Joined
                </span>
                <span className="font-medium text-slate-800">
                  {formatIstDateTime(user.createdAt)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">General Settings</CardTitle>
            <CardDescription>
              Update your organization name, phone number, and about summary.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="org-name">Organization Name *</Label>
                  <Input
                    id="org-name"
                    placeholder="e.g. TechSpark Community"
                    {...register("name")}
                  />
                  {errors.name && (
                    <p className="text-xs text-destructive">
                      {errors.name.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="org-phone">Contact Phone *</Label>
                  <Input
                    id="org-phone"
                    placeholder="+91 98765 43210"
                    {...register("phone")}
                  />
                  {errors.phone && (
                    <p className="text-xs text-destructive">
                      {errors.phone.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="org-email">Account Email (Read-only)</Label>
                <div className="relative flex items-center">
                  <Mail className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="org-email"
                    value={user.email}
                    disabled
                    className="bg-slate-50 pl-9 text-slate-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="org-description">About Organization</Label>
                <Textarea
                  id="org-description"
                  rows={4}
                  placeholder="Share what kind of events, meetups, or workshops your team organizes..."
                  {...register("description")}
                />
                {errors.description && (
                  <p className="text-xs text-destructive">
                    {errors.description.message}
                  </p>
                )}
              </div>

              <div className="flex justify-end border-t pt-4">
                <Button
                  type="submit"
                  disabled={updateProfileMutation.isPending}
                >
                  <Save className="h-4 w-4" />
                  {updateProfileMutation.isPending
                    ? "Saving Profile..."
                    : "Save Changes"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
