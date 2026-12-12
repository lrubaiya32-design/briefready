import type { Metadata } from "next";
import PrintView from "@/components/PrintView";

export const metadata: Metadata = {
  title: "Print brief · BriefReady",
  description: "A clean, printable copy of your brief.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <PrintView />;
}
