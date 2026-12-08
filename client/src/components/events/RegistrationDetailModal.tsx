import { useEffect, useState } from "react";
import { Check, Copy, Mail, Phone, Ticket, User, X } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import type { EventRegistrationItemDto, FormFieldDto } from "@ems/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatIstDateTime } from "@/lib/date";

interface RegistrationDetailModalProps {
  registration: EventRegistrationItemDto | null;
  formFields: FormFieldDto[];
  onClose: () => void;
}

function formatAnswerValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.length > 0 ? value.map(String).join(", ") : "—";
  }
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  return String(value);
}

export function RegistrationDetailModal({
  registration,
  formFields,
  onClose,
}: RegistrationDetailModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!registration) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [registration, onClose]);

  if (!registration) {
    return null;
  }

  const sortedFields = [...formFields].sort((a, b) => a.order - b.order);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(registration.registrationId);
      setCopied(true);
      toast.success("Registration ID copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Unable to copy Registration ID");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reg-modal-title"
    >
      <div
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="reg-modal-title"
                className="text-lg font-semibold text-slate-900"
              >
                Participant Details
              </h3>
              <Badge variant="secondary" className="font-mono text-xs">
                {registration.registrationId}
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={handleCopyId}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
            <p className="text-xs text-slate-500">
              Registered on {formatIstDateTime(registration.createdAt)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid gap-3 rounded-xl border bg-slate-50/70 p-4 text-sm sm:grid-cols-2">
            <p className="flex items-center gap-2 font-medium text-slate-900">
              <User className="h-4 w-4 shrink-0 text-slate-400" />
              <span>{registration.name}</span>
            </p>
            <p className="flex items-center gap-2 font-medium text-indigo-700">
              <Ticket className="h-4 w-4 shrink-0" />
              <span>{registration.ticketCategoryName}</span>
            </p>
            <p className="flex items-center gap-2 break-all text-slate-600">
              <Mail className="h-4 w-4 shrink-0 text-slate-400" />
              <span>{registration.email}</span>
            </p>
            <p className="flex items-center gap-2 text-slate-600">
              <Phone className="h-4 w-4 shrink-0 text-slate-400" />
              <span>{registration.phone || "—"}</span>
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Submitted Form Responses
              </h4>
              {registration.contactId && (
                <Link
                  to={`/dashboard/contacts?contactId=${registration.contactId}`}
                  onClick={onClose}
                >
                  <Badge
                    variant="outline"
                    className="cursor-pointer text-[11px] text-emerald-700 hover:bg-emerald-50"
                  >
                    View in Contacts CRM
                  </Badge>
                </Link>
              )}
            </div>

            <dl className="divide-y rounded-xl border">
              {sortedFields.map((field) => (
                <div
                  key={field.id}
                  className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-3 sm:gap-4"
                >
                  <dt className="font-medium text-slate-600">{field.label}</dt>
                  <dd className="break-words text-slate-900 sm:col-span-2">
                    {formatAnswerValue(registration.data?.[field.id])}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="flex justify-end border-t bg-slate-50 px-6 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
