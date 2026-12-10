import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { X } from "lucide-react";
import { useForm } from "react-hook-form";
import {
  CONTACT_STATUSES,
  createContactSchema,
  type CreateContactInput,
} from "@ems/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateContact } from "@/hooks/useContacts";

interface AddContactModalProps {
  open: boolean;
  onClose: () => void;
}

export function AddContactModal({ open, onClose }: AddContactModalProps) {
  const [tagsRaw, setTagsRaw] = useState("");
  const createMutation = useCreateContact();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateContactInput>({
    resolver: zodResolver(createContactSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      status: "lead",
      tags: [],
      emailMarketingConsent: false,
    },
  });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !createMutation.isPending) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, createMutation.isPending, onClose]);

  if (!open) {
    return null;
  }

  const onSubmit = async (values: CreateContactInput) => {
    const parsedTags = tagsRaw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      await createMutation.mutateAsync({
        ...values,
        tags: parsedTags,
      });
      reset();
      setTagsRaw("");
      onClose();
    } catch {
      // Error toast handled in hook
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onClick={() => !createMutation.isPending && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-contact-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h3 id="add-contact-title" className="text-lg font-semibold text-slate-900">
            Add CRM Contact
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={createMutation.isPending}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 p-6">
          <div className="space-y-1.5">
            <Label htmlFor="contact-name">Full Name *</Label>
            <Input
              id="contact-name"
              placeholder="e.g. Priya Sharma"
              {...register("name")}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="contact-email">Email Address *</Label>
            <Input
              id="contact-email"
              type="email"
              placeholder="priya@example.com"
              {...register("email")}
            />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="contact-phone">Phone Number</Label>
              <Input
                id="contact-phone"
                placeholder="+91 98765 43210"
                {...register("phone")}
              />
              {errors.phone && (
                <p className="text-xs text-destructive">
                  {errors.phone.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contact-status">Status</Label>
              <select
                id="contact-status"
                {...register("status")}
                className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm capitalize text-slate-800 shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {CONTACT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status === "vip" ? "VIP" : status}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="contact-tags">Tags (comma separated)</Label>
            <Input
              id="contact-tags"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="e.g. Speaker, Sponsor, Alumni"
            />
          </div>

          <label className="flex items-start gap-2 rounded-lg border bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
            <input type="checkbox" className="mt-0.5" {...register("emailMarketingConsent")} />
            <span>I confirm this contact explicitly agreed to receive event and organization marketing emails. Registration alone does not count as consent.</span>
          </label>

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={createMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Saving..." : "Add Contact"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
