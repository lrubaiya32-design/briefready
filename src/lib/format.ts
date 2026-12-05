import type { BriefField, ChecklistEntry, Question, ReviewItem } from "./schemas";

/** Plain-text / Markdown formatting for the Copy buttons and the export. */

export function formatItems(items: ReviewItem[]): string {
  return items
    .map((i) => (i.quote ? `- ${i.text} (quote: "${i.quote}")` : `- ${i.text}`))
    .join("\n");
}

export function formatQuestions(questions: Question[]): string {
  return questions.map((q, i) => `${i + 1}. ${q.text}`).join("\n");
}

export function formatBrief(fields: BriefField[]): string {
  return fields.map((f) => `${f.label}: ${f.value}`).join("\n");
}

export function formatChecklist(entries: ChecklistEntry[]): string {
  return entries.map((e) => `- [${e.done ? "x" : " "}] ${e.text}`).join("\n");
}

export interface ExportInput {
  request: string;
  brief: BriefField[];
  checklist: ChecklistEntry[];
  questions: Question[];
  confirmed: ReviewItem[];
  unclear: ReviewItem[];
  missing: ReviewItem[];
  readinessLabel?: string;
  date?: Date;
}

export function toMarkdown(x: ExportInput): string {
  const date = (x.date ?? new Date()).toISOString().slice(0, 10);
  const quoted = x.request
    .split(/\r?\n/)
    .map((l) => `> ${l}`)
    .join("\n");
  const section = (title: string, body: string) => `## ${title}\n\n${body || "_None_"}\n`;
  return [
    `# Project brief\n`,
    `_Made with BriefReady on ${date}. AI can misread a request: check the quotes before using this brief._\n`,
    x.readinessLabel ? `**Readiness:** ${x.readinessLabel}\n` : "",
    section("Original request", quoted),
    section("Brief", x.brief.map((f) => `- **${f.label}:** ${f.value}`).join("\n")),
    section("Checklist", formatChecklist(x.checklist)),
    section("Questions for the client", formatQuestions(x.questions)),
    section("Confirmed", formatItems(x.confirmed)),
    section("Unclear", formatItems(x.unclear)),
    section("Missing", formatItems(x.missing)),
  ]
    .filter(Boolean)
    .join("\n");
}
