import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  Loader2,
  Lock,
  Plus,
  Save,
  Settings2,
  Trash2,
} from "lucide-react";
import {
  FORM_FIELD_PRESETS,
  FORM_FIELD_TYPES,
  isLockedFormField,
  updateFormFieldsSchema,
  type EventDto,
  type FormFieldType,
} from "@ems/shared";
import { DynamicRegistrationForm } from "@/components/forms/DynamicRegistrationForm";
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
import { useUpdateFormFields } from "@/hooks/useEvents";
import { useFormBuilderStore } from "@/stores/formBuilderStore";

interface WizardFormStepProps {
  event: EventDto;
  onBack: () => void;
  onNext: () => void;
}

const FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  text: "Short Text",
  textarea: "Long Text",
  email: "Email",
  phone: "Phone",
  number: "Number",
  dropdown: "Dropdown",
  radio: "Radio Choice",
  checkbox: "Checkboxes",
  date: "Date",
};

export function WizardFormStep({
  event,
  onBack,
  onNext,
}: WizardFormStepProps) {
  const [previewMode, setPreviewMode] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [newOptionText, setNewOptionText] = useState("");

  const {
    fields,
    selectedFieldId,
    isDirty,
    initFields,
    selectField,
    addPresetField,
    addCustomField,
    updateField,
    removeField,
    moveField,
    markSaved,
  } = useFormBuilderStore();

  const saveFormMutation = useUpdateFormFields(event.id);

  useEffect(() => {
    initFields(event.id, event.formFields);
  }, [event.id, event.formFields, initFields]);

  const selectedField = fields.find((f) => f.id === selectedFieldId) ?? null;
  const selectedLocked = selectedField
    ? isLockedFormField(selectedField.id)
    : false;
  const supportsOptions =
    selectedField?.type === "dropdown" ||
    selectedField?.type === "radio" ||
    selectedField?.type === "checkbox";

  const saveFields = async (): Promise<boolean> => {
    setValidationError(null);
    const parsed = updateFormFieldsSchema.safeParse({ formFields: fields });
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message || "Fix form field configuration errors"
      );
      return false;
    }

    try {
      const updated = await saveFormMutation.mutateAsync(parsed.data.formFields);
      markSaved(updated.formFields);
      return true;
    } catch {
      return false;
    }
  };

  const handleSaveAndContinue = async () => {
    if (isDirty) {
      const ok = await saveFields();
      if (!ok) return;
    }
    onNext();
  };

  const handleAddOption = () => {
    if (!selectedField) return;
    const trimmed = newOptionText.trim();
    if (!trimmed) return;
    if (selectedField.options.includes(trimmed)) {
      setNewOptionText("");
      return;
    }
    updateField(selectedField.id, {
      options: [...selectedField.options, trimmed],
    });
    setNewOptionText("");
  };

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg">
              Step 4 · Dynamic Registration Form
            </CardTitle>
            <CardDescription>
              Customize the fields attendees fill out when registering. Full Name,
              Email, and Phone are always required.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={previewMode ? "secondary" : "outline"}
              size="sm"
              onClick={() => setPreviewMode((prev) => !prev)}
            >
              {previewMode ? (
                <>
                  <Settings2 className="h-4 w-4" />
                  Back to Builder
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" />
                  Test Live Form
                </>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void saveFields()}
              disabled={saveFormMutation.isPending || !isDirty}
            >
              {saveFormMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isDirty ? "Save Form" : "Saved"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {validationError && (
            <div className="rounded-lg border border-destructive/40 bg-red-50 px-4 py-2.5 text-xs font-medium text-destructive">
              {validationError}
            </div>
          )}

          {previewMode ? (
            <div className="mx-auto max-w-xl rounded-xl border bg-slate-50/70 p-6">
              <div className="mb-5 space-y-1">
                <h3 className="text-base font-semibold text-slate-900">
                  Live Validation Preview
                </h3>
                <p className="text-xs text-slate-500">
                  Test your required fields, number ranges, and choice inputs below.
                </p>
              </div>
              <DynamicRegistrationForm fields={fields} mode="preview" />
            </div>
          ) : (
            <>
              <div className="space-y-2 rounded-lg border bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Quick-Add Presets
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={addCustomField}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Custom Field
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {FORM_FIELD_PRESETS.map((preset) => {
                    const lockedPresent =
                      Boolean(preset.id) &&
                      fields.some((f) => f.id === preset.id);
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => addPresetField(preset)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          lockedPresent
                            ? "border-slate-200 bg-slate-100 text-slate-500"
                            : "bg-white text-slate-700 hover:border-primary/40 hover:bg-accent"
                        }`}
                      >
                        <Plus className="h-3 w-3" />
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-2.5 lg:col-span-7">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Form Fields ({fields.length})
                  </p>
                  <ul className="space-y-2">
                    {fields.map((field, index) => {
                      const locked = isLockedFormField(field.id);
                      const isSelected = field.id === selectedFieldId;

                      return (
                        <li
                          key={field.id}
                          onClick={() => selectField(field.id)}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${
                            isSelected
                              ? "border-primary bg-accent/40"
                              : "bg-white hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-medium text-slate-400 tabular-nums">
                                #{index + 1}
                              </span>
                              <span className="truncate text-sm font-medium text-slate-900">
                                {field.label}
                              </span>
                              <Badge variant="secondary" className="text-[11px]">
                                {FIELD_TYPE_LABELS[field.type]}
                              </Badge>
                              {field.required && (
                                <Badge
                                  variant="outline"
                                  className="gap-1 border-indigo-200 bg-indigo-50 text-[11px] text-indigo-700"
                                >
                                  {locked && <Lock className="h-2.5 w-2.5" />}
                                  Required
                                </Badge>
                              )}
                            </div>
                          </div>

                          <div
                            className="flex shrink-0 items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              disabled={index === 0}
                              onClick={() => moveField(field.id, "up")}
                              aria-label={`Move ${field.label} up`}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              disabled={index === fields.length - 1}
                              onClick={() => moveField(field.id, "down")}
                              aria-label={`Move ${field.label} down`}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                            {!locked && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-destructive hover:bg-red-50 hover:text-destructive"
                                onClick={() => removeField(field.id)}
                                aria-label={`Delete ${field.label}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="lg:col-span-5">
                  {selectedField ? (
                    <div className="sticky top-20 space-y-4 rounded-xl border bg-white p-4 shadow-sm">
                      <div className="flex items-center justify-between border-b pb-3">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Field Settings
                        </h3>
                        {selectedLocked && (
                          <Badge variant="outline" className="gap-1 text-[11px]">
                            <Lock className="h-3 w-3" />
                            Core Field
                          </Badge>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="field-label">Field Label</Label>
                        <Input
                          id="field-label"
                          value={selectedField.label}
                          onChange={(e) =>
                            updateField(selectedField.id, { label: e.target.value })
                          }
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="field-type">Field Type</Label>
                        <select
                          id="field-type"
                          value={selectedField.type}
                          disabled={selectedLocked}
                          onChange={(e) =>
                            updateField(selectedField.id, {
                              type: e.target.value as FormFieldType,
                            })
                          }
                          className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-sm disabled:cursor-not-allowed disabled:bg-slate-50"
                        >
                          {FORM_FIELD_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {FIELD_TYPE_LABELS[type]}
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedField.type !== "radio" &&
                        selectedField.type !== "checkbox" && (
                          <div className="space-y-1.5">
                            <Label htmlFor="field-placeholder">Placeholder</Label>
                            <Input
                              id="field-placeholder"
                              value={selectedField.placeholder}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  placeholder: e.target.value,
                                })
                              }
                            />
                          </div>
                        )}

                      <label className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={selectedField.required}
                          disabled={selectedLocked}
                          onChange={(e) =>
                            updateField(selectedField.id, {
                              required: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-primary"
                        />
                        <span className="font-medium text-slate-700">
                          Required field
                        </span>
                      </label>

                      {supportsOptions && (
                        <div className="space-y-2 border-t pt-3">
                          <Label>Options</Label>
                          <div className="space-y-1.5">
                            {selectedField.options.map((opt, idx) => (
                              <div key={idx} className="flex items-center gap-1.5">
                                <Input
                                  value={opt}
                                  onChange={(e) => {
                                    const nextOptions = [...selectedField.options];
                                    nextOptions[idx] = e.target.value;
                                    updateField(selectedField.id, {
                                      options: nextOptions,
                                    });
                                  }}
                                />
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  disabled={selectedField.options.length <= 1}
                                  onClick={() =>
                                    updateField(selectedField.id, {
                                      options: selectedField.options.filter(
                                        (_, i) => i !== idx
                                      ),
                                    })
                                  }
                                  aria-label="Remove option"
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                </Button>
                              </div>
                            ))}
                          </div>

                          <div className="flex gap-1.5 pt-1">
                            <Input
                              value={newOptionText}
                              onChange={(e) => setNewOptionText(e.target.value)}
                              placeholder="Add option..."
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddOption();
                                }
                              }}
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={handleAddOption}
                            >
                              Add
                            </Button>
                          </div>
                        </div>
                      )}

                      {selectedField.type === "number" && (
                        <div className="grid grid-cols-2 gap-2 border-t pt-3">
                          <div className="space-y-1">
                            <Label htmlFor="val-min">Min Value</Label>
                            <Input
                              id="val-min"
                              type="number"
                              value={selectedField.validation?.min ?? ""}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  validation: {
                                    ...selectedField.validation,
                                    min: e.target.value
                                      ? Number(e.target.value)
                                      : undefined,
                                  },
                                })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="val-max">Max Value</Label>
                            <Input
                              id="val-max"
                              type="number"
                              value={selectedField.validation?.max ?? ""}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  validation: {
                                    ...selectedField.validation,
                                    max: e.target.value
                                      ? Number(e.target.value)
                                      : undefined,
                                  },
                                })
                              }
                            />
                          </div>
                        </div>
                      )}

                      {(selectedField.type === "text" ||
                        selectedField.type === "textarea") && (
                        <div className="grid grid-cols-2 gap-2 border-t pt-3">
                          <div className="space-y-1">
                            <Label htmlFor="val-min-len">Min Length</Label>
                            <Input
                              id="val-min-len"
                              type="number"
                              min={0}
                              value={selectedField.validation?.minLength ?? ""}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  validation: {
                                    ...selectedField.validation,
                                    minLength: e.target.value
                                      ? Number(e.target.value)
                                      : undefined,
                                  },
                                })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="val-max-len">Max Length</Label>
                            <Input
                              id="val-max-len"
                              type="number"
                              min={1}
                              value={selectedField.validation?.maxLength ?? ""}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  validation: {
                                    ...selectedField.validation,
                                    maxLength: e.target.value
                                      ? Number(e.target.value)
                                      : undefined,
                                  },
                                })
                              }
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">
                      Select a field on the left to edit its label, type, options, or
                      validation settings.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-6">
            <Button type="button" variant="outline" onClick={onBack}>
              Back to Tickets &amp; Dates
            </Button>
            <Button
              type="button"
              onClick={() => void handleSaveAndContinue()}
              disabled={saveFormMutation.isPending}
            >
              {saveFormMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {isDirty ? "Save & Continue" : "Continue to Landing Page"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
