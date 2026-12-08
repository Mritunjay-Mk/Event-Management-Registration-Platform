import { z } from "zod";
import type { FormFieldDto, FormFieldType } from "./event.schema.js";

export const FORM_FIELD_TYPES = [
  "text",
  "textarea",
  "email",
  "phone",
  "number",
  "dropdown",
  "radio",
  "checkbox",
  "date",
] as const;

export const LOCKED_FORM_FIELD_IDS = ["full_name", "email", "phone"] as const;

export function isLockedFormField(id: string): boolean {
  return (LOCKED_FORM_FIELD_IDS as readonly string[]).includes(id);
}

export interface FormFieldPreset {
  key: string;
  id?: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options: string[];
  placeholder: string;
  validation?: {
    min?: number;
    max?: number;
    minLength?: number;
    maxLength?: number;
  };
}

export const FORM_FIELD_PRESETS: FormFieldPreset[] = [
  {
    key: "full_name",
    id: "full_name",
    label: "Full Name",
    type: "text",
    required: true,
    options: [],
    placeholder: "Enter your full name",
    validation: { minLength: 2, maxLength: 100 },
  },
  {
    key: "email",
    id: "email",
    label: "Email Address",
    type: "email",
    required: true,
    options: [],
    placeholder: "you@example.com",
  },
  {
    key: "phone",
    id: "phone",
    label: "Phone Number",
    type: "phone",
    required: true,
    options: [],
    placeholder: "+91 98765 43210",
  },
  {
    key: "college",
    label: "College / University",
    type: "text",
    required: false,
    options: [],
    placeholder: "Enter your college name",
  },
  {
    key: "course_branch",
    label: "Course / Branch",
    type: "text",
    required: false,
    options: [],
    placeholder: "e.g. B.Tech CSE",
  },
  {
    key: "year",
    label: "Year of Study",
    type: "dropdown",
    required: false,
    options: ["1st Year", "2nd Year", "3rd Year", "4th Year", "Graduated"],
    placeholder: "Select year",
  },
  {
    key: "company",
    label: "Company / Organization",
    type: "text",
    required: false,
    options: [],
    placeholder: "Where do you work?",
  },
  {
    key: "designation",
    label: "Designation / Role",
    type: "text",
    required: false,
    options: [],
    placeholder: "e.g. Software Engineer",
  },
  {
    key: "age",
    label: "Age",
    type: "number",
    required: false,
    options: [],
    placeholder: "Enter your age",
    validation: { min: 10, max: 100 },
  },
  {
    key: "gender",
    label: "Gender",
    type: "radio",
    required: false,
    options: ["Male", "Female", "Non-binary", "Prefer not to say"],
    placeholder: "",
  },
  {
    key: "address",
    label: "Address",
    type: "textarea",
    required: false,
    options: [],
    placeholder: "Street, city, state",
  },
];

export function createDefaultFormFields(): FormFieldDto[] {
  return [
    {
      id: "full_name",
      label: "Full Name",
      type: "text",
      required: true,
      options: [],
      placeholder: "Enter your full name",
      order: 0,
      validation: { minLength: 2, maxLength: 100 },
    },
    {
      id: "email",
      label: "Email Address",
      type: "email",
      required: true,
      options: [],
      placeholder: "you@example.com",
      order: 1,
    },
    {
      id: "phone",
      label: "Phone Number",
      type: "phone",
      required: true,
      options: [],
      placeholder: "+91 98765 43210",
      order: 2,
    },
  ];
}

export const formFieldValidationSchema = z
  .object({
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    minLength: z.number().int().min(0).optional(),
    maxLength: z.number().int().min(1).optional(),
  })
  .optional();

export const formFieldSchema = z
  .object({
    id: z.string().trim().min(1, "Field id is required").max(80),
    label: z.string().trim().min(1, "Field label is required").max(100),
    type: z.enum(FORM_FIELD_TYPES),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1)).default([]),
    placeholder: z.string().trim().max(150).optional().default(""),
    order: z.number().int().min(0),
    validation: formFieldValidationSchema,
  })
  .superRefine((field, ctx) => {
    if (
      (field.type === "dropdown" ||
        field.type === "radio" ||
        field.type === "checkbox") &&
      field.options.length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["options"],
        message: `"${field.label}" requires at least one option`,
      });
    }
    if (
      field.validation?.min !== undefined &&
      field.validation?.max !== undefined &&
      field.validation.min > field.validation.max
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["validation", "max"],
        message: `"${field.label}" max value must be >= min value`,
      });
    }
    if (
      field.validation?.minLength !== undefined &&
      field.validation?.maxLength !== undefined &&
      field.validation.minLength > field.validation.maxLength
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["validation", "maxLength"],
        message: `"${field.label}" max length must be >= min length`,
      });
    }
  });

export const updateFormFieldsSchema = z
  .object({
    formFields: z.array(formFieldSchema).min(3),
  })
  .superRefine((data, ctx) => {
    const ids = new Set<string>();
    for (const field of data.formFields) {
      if (ids.has(field.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["formFields"],
          message: `Duplicate field identifier: ${field.id}`,
        });
      }
      ids.add(field.id);
    }

    for (const lockedId of LOCKED_FORM_FIELD_IDS) {
      const found = data.formFields.find((f) => f.id === lockedId);
      if (!found || !found.required) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["formFields"],
          message: `Required default field "${lockedId}" cannot be removed or made optional`,
        });
      }
    }
  });

export type UpdateFormFieldsInput = z.infer<typeof updateFormFieldsSchema>;

const PHONE_REGEX = /^[+\d\s()-]{7,20}$/;

function buildSingleFieldSchema(field: FormFieldDto): z.ZodTypeAny {
  const label = field.label || "Field";
  const minLen = field.validation?.minLength;
  const maxLen = field.validation?.maxLength;

  switch (field.type) {
    case "email": {
      if (field.required) {
        return z
          .string({ required_error: `${label} is required` })
          .trim()
          .min(1, `${label} is required`)
          .email(`Enter a valid email for ${label}`);
      }
      return z
        .string()
        .trim()
        .optional()
        .default("")
        .refine(
          (val) => val === "" || z.string().email().safeParse(val).success,
          `Enter a valid email for ${label}`
        );
    }

    case "phone": {
      if (field.required) {
        return z
          .string({ required_error: `${label} is required` })
          .trim()
          .min(1, `${label} is required`)
          .regex(PHONE_REGEX, `Enter a valid phone number for ${label}`);
      }
      return z
        .string()
        .trim()
        .optional()
        .default("")
        .refine(
          (val) => val === "" || PHONE_REGEX.test(val),
          `Enter a valid phone number for ${label}`
        );
    }

    case "number": {
      const min = field.validation?.min;
      const max = field.validation?.max;

      return z
        .union([z.number(), z.string(), z.undefined(), z.null()])
        .transform((val) => {
          if (val === "" || val === undefined || val === null) return undefined;
          return typeof val === "number" ? val : Number(val);
        })
        .superRefine((num, ctx) => {
          if (num === undefined) {
            if (field.required) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: `${label} is required`,
              });
            }
            return;
          }
          if (!Number.isFinite(num)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `${label} must be a valid number`,
            });
            return;
          }
          if (min !== undefined && num < min) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `${label} must be at least ${min}`,
            });
          }
          if (max !== undefined && num > max) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `${label} must be at most ${max}`,
            });
          }
        });
    }

    case "date": {
      if (field.required) {
        return z
          .string({ required_error: `${label} is required` })
          .trim()
          .min(1, `${label} is required`)
          .refine(
            (val) => !Number.isNaN(Date.parse(val)),
            `Enter a valid date for ${label}`
          );
      }
      return z
        .string()
        .trim()
        .optional()
        .default("")
        .refine(
          (val) => val === "" || !Number.isNaN(Date.parse(val)),
          `Enter a valid date for ${label}`
        );
    }

    case "dropdown":
    case "radio": {
      const allowed = new Set(field.options);
      if (field.required) {
        return z
          .string({ required_error: `${label} is required` })
          .trim()
          .min(1, `Please select an option for ${label}`)
          .refine((val) => allowed.has(val), `Invalid selection for ${label}`);
      }
      return z
        .string()
        .trim()
        .optional()
        .default("")
        .refine(
          (val) => val === "" || allowed.has(val),
          `Invalid selection for ${label}`
        );
    }

    case "checkbox": {
      const allowed = new Set(field.options);
      const base = z
        .array(z.string())
        .optional()
        .default([])
        .refine(
          (items) => items.every((item) => allowed.has(item)),
          `Invalid option selected for ${label}`
        );

      if (field.required) {
        return base.refine(
          (items) => items.length > 0,
          `Select at least one option for ${label}`
        );
      }
      return base;
    }

    case "text":
    case "textarea":
    default: {
      return z
        .string()
        .trim()
        .optional()
        .default("")
        .superRefine((val, ctx) => {
          if (field.required && val.length === 0) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `${label} is required`,
            });
            return;
          }
          if (val.length === 0) return;

          if (minLen !== undefined && val.length < minLen) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `${label} must be at least ${minLen} characters`,
            });
          }
          if (maxLen !== undefined && val.length > maxLen) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `${label} must be ${maxLen} characters or less`,
            });
          }
        });
    }
  }
}

export function buildDynamicRegistrationSchema(formFields: FormFieldDto[]) {
  const shape: Record<string, z.ZodTypeAny> = {};
  const sorted = [...formFields].sort((a, b) => a.order - b.order);
  for (const field of sorted) {
    shape[field.id] = buildSingleFieldSchema(field);
  }
  return z.object(shape);
}
