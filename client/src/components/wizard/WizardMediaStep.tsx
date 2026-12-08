import { useState, type ChangeEvent } from "react";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "react-toastify";
import { getOptimizedImageUrl, type EventDto } from "@ems/shared";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useUpdateEvent, useUploadEventMedia } from "@/hooks/useEvents";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE = 2 * 1024 * 1024;

interface WizardMediaStepProps {
  event: EventDto;
  onBack: () => void;
  onNext: () => void;
}

export function WizardMediaStep({
  event,
  onBack,
  onNext,
}: WizardMediaStepProps) {
  const [uploadingType, setUploadingType] = useState<"banner" | "logo" | null>(null);
  const uploadMutation = useUploadEventMedia(event.id);
  const updateMutation = useUpdateEvent(event.id);

  const handleFileChange = async (
    type: "banner" | "logo",
    fileEvent: ChangeEvent<HTMLInputElement>
  ) => {
    const file = fileEvent.target.files?.[0];
    fileEvent.target.value = "";
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.error("Only JPG, PNG, and WebP images are allowed.");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      toast.error("Image must be 2MB or smaller.");
      return;
    }

    setUploadingType(type);
    try {
      await uploadMutation.mutateAsync({ file, type });
    } catch {
      // Error toast handled in hook
    } finally {
      setUploadingType(null);
    }
  };

  const handleClearMedia = async (type: "banner" | "logo") => {
    try {
      await updateMutation.mutateAsync(
        type === "banner" ? { bannerUrl: "" } : { logoUrl: "" }
      );
    } catch {
      // Error toast handled in hook
    }
  };

  const isBusy = uploadMutation.isPending || updateMutation.isPending;

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg">Step 2 · Event Media</CardTitle>
        <CardDescription>
          Upload an event banner and optional event logo. Images are optimized via
          Cloudinary (JPG, PNG, or WebP up to 2MB).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <Label>Event Banner</Label>
              <p className="text-xs text-slate-500">
                Recommended 1200×630px (16:9). Shown on your event landing page and
                cards.
              </p>
            </div>
            {event.bannerUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleClearMedia("banner")}
                disabled={isBusy}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </Button>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border bg-slate-50">
            {event.bannerUrl ? (
              <img
                src={getOptimizedImageUrl(event.bannerUrl, 1200)}
                alt={`${event.name} banner`}
                width={1200}
                height={630}
                loading="lazy"
                className="aspect-[16/7] w-full object-cover"
              />
            ) : (
              <div className="flex aspect-[16/7] flex-col items-center justify-center gap-2 text-slate-400">
                <ImagePlus className="h-8 w-8" />
                <p className="text-xs text-slate-500">No banner uploaded yet</p>
              </div>
            )}
          </div>

          <div>
            <Label
              htmlFor="banner-upload"
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
            >
              {uploadingType === "banner" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {uploadingType === "banner"
                ? "Uploading banner..."
                : event.bannerUrl
                  ? "Replace Banner"
                  : "Upload Banner"}
            </Label>
            <input
              id="banner-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={isBusy}
              onChange={(e) => void handleFileChange("banner", e)}
              className="sr-only"
            />
          </div>
        </div>

        <div className="space-y-3 border-t pt-6">
          <div className="flex items-center justify-between">
            <div>
              <Label>Event Logo / Badge (optional)</Label>
              <p className="text-xs text-slate-500">
                Square image (e.g. 256×256px) displayed alongside event title.
              </p>
            </div>
            {event.logoUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleClearMedia("logo")}
                disabled={isBusy}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </Button>
            )}
          </div>

          <div className="flex items-center gap-5">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-slate-50 text-slate-400">
              {event.logoUrl ? (
                <img
                  src={getOptimizedImageUrl(event.logoUrl, 256)}
                  alt={`${event.name} logo`}
                  width={96}
                  height={96}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <ImagePlus className="h-6 w-6" />
              )}
            </div>

            <div>
              <Label
                htmlFor="logo-upload"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
              >
                {uploadingType === "logo" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                {uploadingType === "logo"
                  ? "Uploading logo..."
                  : event.logoUrl
                    ? "Replace Logo"
                    : "Upload Logo"}
              </Label>
              <input
                id="logo-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={isBusy}
                onChange={(e) => void handleFileChange("logo", e)}
                className="sr-only"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-6">
          <Button type="button" variant="outline" onClick={onBack} disabled={isBusy}>
            Back to Details
          </Button>
          <Button type="button" onClick={onNext} disabled={isBusy}>
            Continue
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
