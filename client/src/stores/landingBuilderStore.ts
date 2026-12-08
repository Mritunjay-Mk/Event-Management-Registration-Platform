import { create } from "zustand";
import {
  createDefaultSectionContent,
  LANDING_SECTION_LABELS,
  type EventDto,
  type EventLandingPageDto,
  type LandingSectionDto,
  type LandingSectionType,
  type LandingTemplate,
} from "@ems/shared";

interface LandingDraftSnapshot {
  landingPage: EventLandingPageDto;
  description: string;
}

interface LandingBuilderState {
  eventId: string | null;
  draft: LandingDraftSnapshot | null;
  past: LandingDraftSnapshot[];
  future: LandingDraftSnapshot[];
  selectedSectionId: string | null;
  isDirty: boolean;
  initDraft: (event: EventDto) => void;
  selectSection: (id: string | null) => void;
  setTemplate: (template: LandingTemplate) => void;
  setTheme: (patch: Partial<EventLandingPageDto["theme"]>) => void;
  setHero: (patch: { heroHeading?: string; heroSubheading?: string }) => void;
  setDescription: (description: string) => void;
  setHighlights: (highlights: string[]) => void;
  addSection: (type: LandingSectionType) => void;
  removeSection: (id: string) => void;
  moveSection: (id: string, direction: "up" | "down") => void;
  toggleSectionVisibility: (id: string) => void;
  updateSectionTitle: (id: string, title: string) => void;
  updateSectionContent: (id: string, content: unknown) => void;
  undo: () => void;
  redo: () => void;
  markSaved: (event: EventDto) => void;
  resetBuilder: () => void;
}

const MAX_HISTORY = 25;

function cloneSnapshot(snapshot: LandingDraftSnapshot): LandingDraftSnapshot {
  return JSON.parse(JSON.stringify(snapshot)) as LandingDraftSnapshot;
}

function normalizeSections(sections: LandingSectionDto[]): LandingSectionDto[] {
  return sections.map((section, index) => ({ ...section, order: index }));
}

function generateSectionId(
  type: LandingSectionType,
  existing: LandingSectionDto[]
): string {
  const ids = new Set(existing.map((s) => s.id));
  if (!ids.has(type)) return type;
  let counter = 2;
  while (ids.has(`${type}_${counter}`)) {
    counter += 1;
  }
  return `${type}_${counter}`;
}

function pushCommit(
  state: LandingBuilderState,
  nextSnapshot: LandingDraftSnapshot
): Partial<LandingBuilderState> {
  if (!state.draft) return {};
  const nextPast = [...state.past, cloneSnapshot(state.draft)].slice(-MAX_HISTORY);
  return {
    draft: nextSnapshot,
    past: nextPast,
    future: [],
    isDirty: true,
  };
}

export const useLandingBuilderStore = create<LandingBuilderState>((set, get) => ({
  eventId: null,
  draft: null,
  past: [],
  future: [],
  selectedSectionId: null,
  isDirty: false,

  initDraft: (event) => {
    const state = get();
    if (state.eventId === event.id && state.isDirty && state.draft) {
      return;
    }

    const sortedSections = normalizeSections(
      [...event.landingPage.sections].sort((a, b) => a.order - b.order)
    );

    const snapshot: LandingDraftSnapshot = {
      landingPage: {
        ...event.landingPage,
        theme: { ...event.landingPage.theme },
        highlights: [...event.landingPage.highlights],
        sections: sortedSections,
      },
      description: event.description,
    };

    set({
      eventId: event.id,
      draft: cloneSnapshot(snapshot),
      past: [],
      future: [],
      selectedSectionId: sortedSections[0]?.id ?? null,
      isDirty: false,
    });
  },

  selectSection: (id) => set({ selectedSectionId: id }),

  setTemplate: (template) => {
    const state = get();
    if (!state.draft || state.draft.landingPage.template === template) return;
    const next = cloneSnapshot(state.draft);
    next.landingPage.template = template;
    set(pushCommit(state, next));
  },

  setTheme: (patch) => {
    const state = get();
    if (!state.draft) return;
    const next = cloneSnapshot(state.draft);
    next.landingPage.theme = { ...next.landingPage.theme, ...patch };
    set(pushCommit(state, next));
  },

  setHero: (patch) => {
    const state = get();
    if (!state.draft) return;
    const next = cloneSnapshot(state.draft);
    if (patch.heroHeading !== undefined) {
      next.landingPage.heroHeading = patch.heroHeading;
    }
    if (patch.heroSubheading !== undefined) {
      next.landingPage.heroSubheading = patch.heroSubheading;
    }
    set(pushCommit(state, next));
  },

  setDescription: (description) => {
    const state = get();
    if (!state.draft) return;
    const next = cloneSnapshot(state.draft);
    next.description = description;
    set(pushCommit(state, next));
  },

  setHighlights: (highlights) => {
    const state = get();
    if (!state.draft) return;
    const next = cloneSnapshot(state.draft);
    next.landingPage.highlights = highlights;
    set(pushCommit(state, next));
  },

  addSection: (type) => {
    const state = get();
    if (!state.draft) return;
    const next = cloneSnapshot(state.draft);
    const id = generateSectionId(type, next.landingPage.sections);
    const newSection: LandingSectionDto = {
      id,
      type,
      title: LANDING_SECTION_LABELS[type],
      visible: true,
      order: next.landingPage.sections.length,
      content: createDefaultSectionContent(type),
    };
    next.landingPage.sections = normalizeSections([
      ...next.landingPage.sections,
      newSection,
    ]);
    set({
      ...pushCommit(state, next),
      selectedSectionId: id,
    });
  },

  removeSection: (id) => {
    const state = get();
    if (!state.draft) return;
    const next = cloneSnapshot(state.draft);
    next.landingPage.sections = normalizeSections(
      next.landingPage.sections.filter((s) => s.id !== id)
    );
    const nextSelected =
      state.selectedSectionId === id
        ? (next.landingPage.sections[0]?.id ?? null)
        : state.selectedSectionId;
    set({
      ...pushCommit(state, next),
      selectedSectionId: nextSelected,
    });
  },

  moveSection: (id, direction) => {
    const state = get();
    if (!state.draft) return;
    const list = [...state.draft.landingPage.sections];
    const index = list.findIndex((s) => s.id === id);
    if (index === -1) return;
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= list.length) return;

    const next = cloneSnapshot(state.draft);
    const [moved] = next.landingPage.sections.splice(index, 1);
    next.landingPage.sections.splice(target, 0, moved);
    next.landingPage.sections = normalizeSections(next.landingPage.sections);
    set(pushCommit(state, next));
  },

  toggleSectionVisibility: (id) => {
    const state = get();
    if (!state.draft) return;
    const next = cloneSnapshot(state.draft);
    next.landingPage.sections = next.landingPage.sections.map((s) =>
      s.id === id ? { ...s, visible: !s.visible } : s
    );
    set(pushCommit(state, next));
  },

  updateSectionTitle: (id, title) => {
    const state = get();
    if (!state.draft) return;
    const next = cloneSnapshot(state.draft);
    next.landingPage.sections = next.landingPage.sections.map((s) =>
      s.id === id ? { ...s, title } : s
    );
    set(pushCommit(state, next));
  },

  updateSectionContent: (id, content) => {
    const state = get();
    if (!state.draft) return;
    const next = cloneSnapshot(state.draft);
    next.landingPage.sections = next.landingPage.sections.map((s) =>
      s.id === id ? { ...s, content } : s
    );
    set(pushCommit(state, next));
  },

  undo: () => {
    const state = get();
    if (state.past.length === 0 || !state.draft) return;
    const previous = state.past[state.past.length - 1];
    const nextPast = state.past.slice(0, -1);
    const nextFuture = [cloneSnapshot(state.draft), ...state.future].slice(
      0,
      MAX_HISTORY
    );
    set({
      draft: cloneSnapshot(previous),
      past: nextPast,
      future: nextFuture,
      isDirty: true,
    });
  },

  redo: () => {
    const state = get();
    if (state.future.length === 0 || !state.draft) return;
    const [nextSnapshot, ...restFuture] = state.future;
    const nextPast = [...state.past, cloneSnapshot(state.draft)].slice(
      -MAX_HISTORY
    );
    set({
      draft: cloneSnapshot(nextSnapshot),
      past: nextPast,
      future: restFuture,
      isDirty: true,
    });
  },

  markSaved: (event) => {
    const sortedSections = normalizeSections(
      [...event.landingPage.sections].sort((a, b) => a.order - b.order)
    );
    set({
      draft: cloneSnapshot({
        landingPage: {
          ...event.landingPage,
          sections: sortedSections,
        },
        description: event.description,
      }),
      past: [],
      future: [],
      isDirty: false,
    });
  },

  resetBuilder: () =>
    set({
      eventId: null,
      draft: null,
      past: [],
      future: [],
      selectedSectionId: null,
      isDirty: false,
    }),
}));
