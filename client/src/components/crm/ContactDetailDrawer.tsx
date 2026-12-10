import { useEffect, useState, type FormEvent } from "react";
import {
  Calendar,
  Mail,
  Phone,
  Plus,
  Save,
  StickyNote,
  Tag,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { CONTACT_STATUSES, type ContactStatus } from "@ems/shared";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  useAddContactNote,
  useContactDetail,
  useDeleteContact,
  useDeleteContactNote,
  useUpdateContact,
} from "@/hooks/useContacts";
import { formatIstDateTime } from "@/lib/date";

interface ContactDetailDrawerProps {
  contactId: string | null;
  onClose: () => void;
}

export const CONTACT_STATUS_BADGE_CLASS: Record<ContactStatus, string> = {
  lead: "border-sky-200 bg-sky-50 text-sky-700",
  registered: "border-indigo-200 bg-indigo-50 text-indigo-700",
  attended: "border-emerald-200 bg-emerald-50 text-emerald-700",
  vip: "border-amber-200 bg-amber-50 text-amber-800",
  inactive: "border-slate-200 bg-slate-100 text-slate-600",
};

export function ContactDetailDrawer({
  contactId,
  onClose,
}: ContactDetailDrawerProps) {
  const { data, isLoading, isError } = useContactDetail(
    contactId ?? undefined
  );
  const updateMutation = useUpdateContact();
  const deleteMutation = useDeleteContact();
  const addNoteMutation = useAddContactNote();
  const deleteNoteMutation = useDeleteContactNote();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState<ContactStatus>("registered");
  const [emailMarketingConsent, setEmailMarketingConsent] = useState(false);
  const [newTag, setNewTag] = useState("");
  const [noteText, setNoteText] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const contact = data?.contact;
  const registrations = data?.registrations ?? [];

  useEffect(() => {
    if (!contact) return;
    setName(contact.name);
    setPhone(contact.phone);
    setStatus(contact.status);
    setEmailMarketingConsent(contact.emailMarketingConsent);
  }, [contact]);

  useEffect(() => {
    if (!contactId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !confirmDeleteOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [contactId, confirmDeleteOpen, onClose]);

  if (!contactId) {
    return null;
  }

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    if (!contact) return;
    updateMutation.mutate({
      id: contact.id,
      values: { name, phone, status, emailMarketingConsent },
    });
  };

  const handleAddTag = (e: FormEvent) => {
    e.preventDefault();
    if (!contact) return;
    const trimmed = newTag.trim();
    if (!trimmed) return;

    const alreadyExists = contact.tags.some(
      (t) => t.toLowerCase() === trimmed.toLowerCase()
    );
    if (alreadyExists) {
      setNewTag("");
      return;
    }

    updateMutation.mutate(
      {
        id: contact.id,
        values: { tags: [...contact.tags, trimmed] },
      },
      {
        onSuccess: () => setNewTag(""),
      }
    );
  };

  const handleRemoveTag = (tagToRemove: string) => {
    if (!contact) return;
    updateMutation.mutate({
      id: contact.id,
      values: {
        tags: contact.tags.filter((t) => t !== tagToRemove),
      },
    });
  };

  const handleAddNote = (e: FormEvent) => {
    e.preventDefault();
    if (!contact) return;
    const clean = noteText.trim();
    if (!clean) return;

    addNoteMutation.mutate(
      { contactId: contact.id, values: { text: clean } },
      {
        onSuccess: () => setNoteText(""),
      }
    );
  };

  const handleDeleteContact = async () => {
    if (!contact) return;
    try {
      await deleteMutation.mutateAsync(contact.id);
      setConfirmDeleteOpen(false);
      onClose();
    } catch {
      // Error toast handled in hook
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-drawer-title"
      >
        <aside
          className="flex h-full w-full max-w-xl flex-col border-l bg-white shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="contact-drawer-title"
                  className="truncate text-lg font-semibold text-slate-900"
                >
                  {contact ? contact.name : "Contact Profile"}
                </h3>
                {contact && (
                  <Badge
                    variant="outline"
                    className={`capitalize ${CONTACT_STATUS_BADGE_CLASS[contact.status]}`}
                  >
                    {contact.status === "vip" ? "VIP" : contact.status}
                  </Badge>
                )}
              </div>
              {contact && (
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {contact.email}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1">
              {contact && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="text-destructive hover:bg-red-50 hover:text-destructive"
                  aria-label="Delete contact"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close contact drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto p-6">
            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-32 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-40 w-full rounded-xl" />
              </div>
            ) : isError || !contact ? (
              <div className="rounded-xl border border-destructive/30 bg-red-50 p-4 text-sm text-destructive">
                Unable to load contact profile.
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleSaveProfile}
                  className="space-y-4 rounded-xl border bg-slate-50/70 p-4"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Contact Information & Pipeline
                    </h4>
                    <span className="text-xs text-slate-500">
                      {contact.eventsCount} events registered
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="drawer-name" className="text-xs">
                        Full Name
                      </Label>
                      <Input
                        id="drawer-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="bg-white"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="drawer-phone" className="text-xs">
                        Phone
                      </Label>
                      <Input
                        id="drawer-phone"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91..."
                        className="bg-white"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2 rounded-lg border bg-white p-3 text-xs leading-relaxed text-slate-700">
                    <input type="checkbox" className="mt-0.5" checked={emailMarketingConsent} onChange={(event) => setEmailMarketingConsent(event.target.checked)} />
                    <span>Explicitly opted in to marketing emails. Do not enable based on event registration alone.</span>
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Email</Label>
                      <div className="flex h-9 items-center gap-2 rounded-md border bg-slate-100 px-3 text-xs text-slate-600">
                        <Mail className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{contact.email}</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="drawer-status" className="text-xs">
                        CRM Status
                      </Label>
                      <select
                        id="drawer-status"
                        value={status}
                        onChange={(e) =>
                          setStatus(e.target.value as ContactStatus)
                        }
                        className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm capitalize text-slate-800 shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        {CONTACT_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s === "vip" ? "VIP" : s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                    <span>
                      {contact.firstSourceEventName
                        ? `First sourced from: ${contact.firstSourceEventName}`
                        : "Added manually to CRM"}
                    </span>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={updateMutation.isPending}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {updateMutation.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </form>

                <section className="space-y-3 rounded-xl border p-4">
                  <div className="flex items-center gap-2">
                    <Tag className="h-4 w-4 text-primary" />
                    <h4 className="text-sm font-semibold text-slate-900">
                      Tags
                    </h4>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {contact.tags.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No tags assigned yet. Add labels like Speaker, VIP, or
                        Campus Lead.
                      </p>
                    ) : (
                      contact.tags.map((tag) => (
                        <Badge
                          key={tag}
                          variant="secondary"
                          className="gap-1 pr-1.5 text-xs"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            disabled={updateMutation.isPending}
                            className="rounded-full p-0.5 hover:bg-slate-200"
                            aria-label={`Remove tag ${tag}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleAddTag} className="flex gap-2">
                    <Input
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      placeholder="Add a tag..."
                      maxLength={30}
                      className="h-8 text-xs"
                    />
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      disabled={
                        !newTag.trim() ||
                        updateMutation.isPending ||
                        contact.tags.length >= 20
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  </form>
                </section>

                <section className="space-y-3 rounded-xl border p-4">
                  <div className="flex items-center gap-2">
                    <StickyNote className="h-4 w-4 text-primary" />
                    <h4 className="text-sm font-semibold text-slate-900">
                      Organizer Notes ({contact.notes.length})
                    </h4>
                  </div>

                  <form onSubmit={handleAddNote} className="space-y-2">
                    <Textarea
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Add internal notes, follow-up context, or sponsor discussions..."
                      rows={2}
                      maxLength={1000}
                    />
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={!noteText.trim() || addNoteMutation.isPending}
                      >
                        {addNoteMutation.isPending ? "Saving..." : "Add Note"}
                      </Button>
                    </div>
                  </form>

                  {contact.notes.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No notes recorded for this contact yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {contact.notes.map((note) => (
                        <li
                          key={note.id}
                          className="group flex items-start justify-between gap-3 rounded-lg border bg-slate-50/70 p-3 text-xs"
                        >
                          <div className="space-y-1">
                            <p className="whitespace-pre-wrap text-slate-800">
                              {note.text}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {formatIstDateTime(note.createdAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              deleteNoteMutation.mutate({
                                contactId: contact.id,
                                noteId: note.id,
                              })
                            }
                            disabled={deleteNoteMutation.isPending}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-destructive"
                            aria-label="Delete note"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="space-y-3 rounded-xl border p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-primary" />
                      <h4 className="text-sm font-semibold text-slate-900">
                        Event History ({registrations.length})
                      </h4>
                    </div>
                    {contact.phone && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <Phone className="h-3 w-3" />
                        {contact.phone}
                      </span>
                    )}
                  </div>

                  {registrations.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No event registrations linked to this email yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {registrations.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3 rounded-lg border p-3 text-xs"
                        >
                          <div className="min-w-0 space-y-1">
                            <Link
                              to={`/dashboard/events/${item.eventId}`}
                              onClick={onClose}
                              className="block truncate font-medium text-slate-900 hover:text-primary hover:underline"
                            >
                              {item.eventName}
                            </Link>
                            <div className="flex flex-wrap items-center gap-2 text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <Ticket className="h-3 w-3" />
                                {item.ticketCategoryName}
                              </span>
                              <span>·</span>
                              <span className="font-mono">
                                {item.registrationId}
                              </span>
                            </div>
                          </div>
                          <span className="shrink-0 text-[11px] text-slate-500">
                            {formatIstDateTime(item.createdAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )}
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete contact from CRM?"
        description={`This removes "${contact?.name ?? ""}" and their internal CRM notes/tags. Existing event registration records remain intact.`}
        confirmLabel="Delete Contact"
        destructive
        isLoading={deleteMutation.isPending}
        onConfirm={handleDeleteContact}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
