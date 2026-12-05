/**
 * The fixed checklist of key decisions every project brief needs.
 * Order here = priority order for client questions (most important first).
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
  "budget",
  "other",
] as const;

export type TopicId = (typeof TOPIC_IDS)[number];

export interface TopicDef {
  id: TopicId;
  /** Label used in the brief and checklist. */
  label: string;
  /** Text shown for a Missing item. */
  missingText: string;
  /** Is this one of the key decisions checked by the gap check? */
  required: boolean;
}

export const TOPICS: Record<TopicId, TopicDef> = {
  deadline: {
    id: "deadline",
    label: "Deadline",
    missingText: "No go-live date or deadline is given.",
    required: true,
  },
  done: {
    id: "done",
    label: "Definition of done",
    missingText: "Nothing says what counts as finished or how the work is accepted.",
    required: true,
  },
  deliverable: {
    id: "deliverable",
    label: "Type of deliverable",
    missingText: "It is not stated what is being built or delivered.",
    required: true,
  },
  pages: {
    id: "pages",
    label: "Pages / screens",
    missingText: "No pages or screens are listed.",
    required: true,
  },
  features: {
    id: "features",
    label: "Main features",
    missingText: "No specific features are listed.",
    required: true,
  },
  content: {
    id: "content",
    label: "Who provides content",
    missingText: "It is not stated who provides the text, images or other content.",
    required: true,
  },
  audience: {
    id: "audience",
    label: "Target audience",
    missingText: "The target audience or users are not described.",
    required: true,
  },
  design: {
    id: "design",
    label: "Design / branding",
    missingText: "No design direction, brand colours or logo are mentioned.",
    required: true,
  },
  platform: {
    id: "platform",
    label: "Platform / tech constraints",
    missingText: "No platform, hosting or technology constraints are given.",
    required: true,
  },
  budget: {
    id: "budget",
    label: "Budget",
    missingText: "No budget is given.",
    required: false,
  },
  other: {
    id: "other",
    label: "Other notes",
    missingText: "",
    required: false,
  },
};

export const REQUIRED_TOPICS: TopicId[] = TOPIC_IDS.filter((t) => TOPICS[t].required);

export function topicPriority(topic: TopicId): number {
  return TOPIC_IDS.indexOf(topic);
}
