import { create } from "zustand";
import {
  createDefaultFormFields,
  isLockedFormField,
  type FormFieldDto,
  type FormFieldPreset,
} from "@ems/shared";

interface FormBuilderState {
  eventId: string | null;
  fields: FormFieldDto[];
  selectedFieldId: string | null;
  isDirty: boolean;
  initFields: (eventId: string, serverFields: FormFieldDto[]) => void;
  selectField: (id: string | null) => void;
  addPresetField: (preset: FormFieldPreset) => void;
  addCustomField: () => void;
  updateField: (id: string, patch: Partial<FormFieldDto>) => void;
  removeField: (id: string) => void;
  moveField: (id: string, direction: "up" | "down") => void;
  markSaved: (savedFields: FormFieldDto[]) => void;
  resetFormBuilder: () => void;
}

function normalizeOrder(fields: FormFieldDto[]): FormFieldDto[] {
  return fields.map((field, index) => ({ ...field, order: index }));
}

function generateFieldId(baseKey: string, existing: FormFieldDto[]): string {
  const existingIds = new Set(existing.map((f) => f.id));
  if (!existingIds.has(baseKey)) return baseKey;
  let counter = 2;
  while (existingIds.has(`${baseKey}_${counter}`)) {
    counter += 1;
  }
  return `${baseKey}_${counter}`;
}

export const useFormBuilderStore = create<FormBuilderState>((set, get) => ({
  eventId: null,
  fields: [],
  selectedFieldId: null,
  isDirty: false,

  initFields: (eventId, serverFields) => {
    const state = get();
    if (state.eventId === eventId && state.isDirty) {
      return;
    }
    const base =
      serverFields.length > 0
        ? [...serverFields].sort((a, b) => a.order - b.order)
        : createDefaultFormFields();
    set({
      eventId,
      fields: normalizeOrder(base),
      selectedFieldId: base[0]?.id ?? null,
      isDirty: false,
    });
  },

  selectField: (id) => set({ selectedFieldId: id }),

  addPresetField: (preset) => {
    const { fields } = get();
    if (preset.id) {
      const existing = fields.find((f) => f.id === preset.id);
      if (existing) {
        set({ selectedFieldId: existing.id });
        return;
      }
    }

    const id = generateFieldId(preset.key, fields);
    const nextField: FormFieldDto = {
      id,
      label: preset.label,
      type: preset.type,
      required: preset.required,
      options: [...preset.options],
      placeholder: preset.placeholder,
      order: fields.length,
      validation: preset.validation ? { ...preset.validation } : undefined,
    };

    set({
      fields: normalizeOrder([...fields, nextField]),
      selectedFieldId: id,
      isDirty: true,
    });
  },

  addCustomField: () => {
    const { fields } = get();
    const id = generateFieldId("custom_field", fields);
    const nextField: FormFieldDto = {
      id,
      label: "Custom Question",
      type: "text",
      required: false,
      options: [],
      placeholder: "Enter your response",
      order: fields.length,
    };

    set({
      fields: normalizeOrder([...fields, nextField]),
      selectedFieldId: id,
      isDirty: true,
    });
  },

  updateField: (id, patch) => {
    const { fields } = get();
    const locked = isLockedFormField(id);

    const updated = fields.map((field) => {
      if (field.id !== id) return field;
      const nextType = locked ? field.type : (patch.type ?? field.type);
      const needsOptions =
        nextType === "dropdown" || nextType === "radio" || nextType === "checkbox";

      let nextOptions = patch.options ?? field.options;
      if (needsOptions && nextOptions.length === 0) {
        nextOptions = ["Option 1", "Option 2"];
      }
      if (!needsOptions) {
        nextOptions = [];
      }

      return {
        ...field,
        ...patch,
        id: field.id,
        type: nextType,
        required: locked ? true : (patch.required ?? field.required),
        options: nextOptions,
      };
    });

    set({ fields: updated, isDirty: true });
  },

  removeField: (id) => {
    if (isLockedFormField(id)) return;
    const { fields, selectedFieldId } = get();
    const filtered = normalizeOrder(fields.filter((f) => f.id !== id));
    const nextSelected =
      selectedFieldId === id ? (filtered[0]?.id ?? null) : selectedFieldId;

    set({
      fields: filtered,
      selectedFieldId: nextSelected,
      isDirty: true,
    });
  },

  moveField: (id, direction) => {
    const { fields } = get();
    const index = fields.findIndex((f) => f.id === id);
    if (index === -1) return;

    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= fields.length) return;

    const reordered = [...fields];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    set({
      fields: normalizeOrder(reordered),
      isDirty: true,
    });
  },

  markSaved: (savedFields) =>
    set({
      fields: normalizeOrder([...savedFields].sort((a, b) => a.order - b.order)),
      isDirty: false,
    }),

  resetFormBuilder: () =>
    set({
      eventId: null,
      fields: [],
      selectedFieldId: null,
      isDirty: false,
    }),
}));
