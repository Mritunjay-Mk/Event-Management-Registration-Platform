import { create } from "zustand";
import type { EventBasicDetailsInput } from "@ems/shared";

interface WizardState {
  currentStep: number;
  basicDraft: Partial<EventBasicDetailsInput> | null;
  setCurrentStep: (step: number) => void;
  setBasicDraft: (draft: Partial<EventBasicDetailsInput> | null) => void;
  resetWizard: () => void;
}

export const useWizardStore = create<WizardState>((set) => ({
  currentStep: 1,
  basicDraft: null,
  setCurrentStep: (step) => set({ currentStep: Math.min(6, Math.max(1, step)) }),
  setBasicDraft: (draft) => set({ basicDraft: draft }),
  resetWizard: () => set({ currentStep: 1, basicDraft: null }),
}));
