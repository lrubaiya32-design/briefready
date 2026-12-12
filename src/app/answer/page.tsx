import type { Metadata } from "next";
import AnswerPage from "@/components/AnswerPage";

export const metadata: Metadata = {
  title: "Questions about your project",
  description: "Answer a few questions from your freelancer.",
  // Every link is private to one client: keep these pages out of search engines.
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AnswerPage />;
}
