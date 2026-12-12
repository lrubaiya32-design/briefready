import type { Metadata } from "next";
import AnswerPage from "@/components/AnswerPage";

export const metadata: Metadata = {
  title: "Questions about your project",
  description: "Answer a few questions from your freelancer.",
  // What a chat app shows when the freelancer sends the link: about the client's project, not about BriefReady.
  openGraph: { title: "Questions about your project", description: "Answer a few questions from your freelancer." },
  twitter: { title: "Questions about your project", description: "Answer a few questions from your freelancer." },
  // Every link is private to one client: keep these pages out of search engines.
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AnswerPage />;
}
