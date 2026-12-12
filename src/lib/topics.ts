/**
 * Key decisions a project brief needs. Each project type has its own fixed
 * list (in code), always starting with the deadline and the definition of
 * done. Order in a type's list = priority order for client questions.
 */

export const TOPIC_IDS = [
  "deadline",
  "done",
  "deliverable",
  "pages",
  "features",
  "content",
  "audience",
  "design",
  "platform",
  // mobile app
  "app_platforms",
  "login",
  "offline",
  "store",
  // design job
  "formats",
  "revisions",
  "source_files",
  "brand_assets",
  // content writing
  "pieces",
  "word_count",
  "tone",
  "seo",
  // extras, never counted as Missing
  "budget",
  "other",
] as const;

export type TopicId = (typeof TOPIC_IDS)[number];

export const PROJECT_TYPES = ["website", "app", "design", "content", "other"] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  website: "Website",
  app: "Mobile app",
  design: "Design job",
  content: "Content writing",
  other: "Other",
};

export function isProjectType(v: unknown): v is ProjectType {
  return typeof v === "string" && (PROJECT_TYPES as readonly string[]).includes(v);
}

export interface TopicDef {
  id: TopicId;
  /** Label used in the brief and checklist. */
  label: string;
  /** Text shown for a Missing item. */
  missingText: string;
}

export const TOPICS: Record<TopicId, TopicDef> = {
  deadline: { id: "deadline", label: "Deadline", missingText: "No go-live date or deadline is given." },
  done: {
    id: "done",
    label: "Definition of done",
    missingText: "Nothing says what counts as finished or how the work is accepted.",
  },
  deliverable: {
    id: "deliverable",
    label: "Type of deliverable",
    missingText: "It is not stated what is being built or delivered.",
  },
  pages: { id: "pages", label: "Pages / screens", missingText: "No pages or screens are listed." },
  features: { id: "features", label: "Main features", missingText: "No specific features are listed." },
  content: {
    id: "content",
    label: "Who provides content",
    missingText: "It is not stated who provides the text, images or other content.",
  },
  audience: {
    id: "audience",
    label: "Target audience",
    missingText: "The target audience or users are not described.",
  },
  design: {
    id: "design",
    label: "Design / branding",
    missingText: "No design direction, brand colours or logo are mentioned.",
  },
  platform: {
    id: "platform",
    label: "Platform / tech constraints",
    missingText: "No platform, hosting or technology constraints are given.",
  },
  app_platforms: {
    id: "app_platforms",
    label: "Platforms (Android / iOS)",
    missingText: "It is not stated whether the app is for Android, iPhone or both.",
  },
  login: {
    id: "login",
    label: "Login / user accounts",
    missingText: "It is not stated whether users need to sign up or log in.",
  },
  offline: {
    id: "offline",
    label: "Offline use",
    missingText: "It is not stated whether the app must work without internet.",
  },
  store: {
    id: "store",
    label: "App store publishing",
    missingText: "Nothing says who publishes the app on Google Play / the App Store.",
  },
  formats: { id: "formats", label: "Formats and sizes", missingText: "No file formats or sizes are listed." },
  revisions: {
    id: "revisions",
    label: "Number of revisions",
    missingText: "The number of revision rounds is not agreed.",
  },
  source_files: {
    id: "source_files",
    label: "Source files",
    missingText: "It is not stated whether editable source files are included.",
  },
  brand_assets: {
    id: "brand_assets",
    label: "Brand assets",
    missingText: "No logo, brand colours or fonts to use are mentioned.",
  },
  pieces: {
    id: "pieces",
    label: "Number of pieces",
    missingText: "The number of articles, posts or pieces is not stated.",
  },
  word_count: {
    id: "word_count",
    label: "Word count / length",
    missingText: "The length of each piece is not given.",
  },
  tone: { id: "tone", label: "Tone of voice", missingText: "The tone or style of the writing is not described." },
  seo: { id: "seo", label: "SEO keywords", missingText: "No keywords for search engines are given." },
  budget: { id: "budget", label: "Budget", missingText: "No budget is given." },
  other: { id: "other", label: "Other notes", missingText: "" },
};

/** The original nine key decisions (Rounds 1-2). Used for websites and "other". */
const GENERAL: TopicId[] = [
  "deadline",
  "done",
  "deliverable",
  "pages",
  "features",
  "content",
  "audience",
  "design",
  "platform",
];

/** Fixed key-decision list per project type, in question priority order. */
export const TYPE_TOPICS: Record<ProjectType, TopicId[]> = {
  website: GENERAL,
  app: ["deadline", "done", "deliverable", "app_platforms", "features", "login", "offline", "store", "design"],
  design: ["deadline", "done", "deliverable", "formats", "revisions", "source_files", "brand_assets", "audience"],
  content: ["deadline", "done", "deliverable", "pieces", "word_count", "tone", "audience", "seo"],
  other: GENERAL,
};

/** Per-type label overrides (same topic, clearer wording for that kind of job). */
const LABEL_OVERRIDES: Partial<Record<ProjectType, Partial<Record<TopicId, string>>>> = {
  website: { platform: "Hosting, domain and platform" },
  app: { features: "Main features / screens", design: "App design / branding" },
  content: { audience: "Readers / audience" },
};

export const DEFAULT_TYPE: ProjectType = "website";

/** Key decisions of the default (website) type. */
export const REQUIRED_TOPICS: TopicId[] = TYPE_TOPICS[DEFAULT_TYPE];

export function requiredTopics(type: ProjectType = DEFAULT_TYPE): TopicId[] {
  return TYPE_TOPICS[type];
}

export function topicLabel(topic: TopicId, type: ProjectType = DEFAULT_TYPE): string {
  return LABEL_OVERRIDES[type]?.[topic] ?? TOPICS[topic].label;
}

/** Lower = asked earlier. The type's own list comes first, then the global order. */
export function topicPriority(topic: TopicId, type: ProjectType = DEFAULT_TYPE): number {
  const own = TYPE_TOPICS[type].indexOf(topic);
  return own >= 0 ? own : 100 + TOPIC_IDS.indexOf(topic);
}
