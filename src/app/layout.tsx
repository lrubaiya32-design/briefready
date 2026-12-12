import type { Metadata, Viewport } from "next";
import "./globals.css";

const TITLE = "BriefReady: turn a vague client request into a clear brief";
const DESCRIPTION =
  "Paste or upload a vague client request (English, Hindi or Bengali) and get a clear brief: what is Confirmed with the client's own words, what is Unclear, what is Missing, and the questions to send. No sign-up.";

/** Absolute URLs for the social preview images (the production address on Vercel). */
const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "https://briefready-jade-delta.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: "BriefReady",
  openGraph: {
    type: "website",
    siteName: "BriefReady",
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#4338ca",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-100 text-slate-900 antialiased print:bg-white">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-indigo-800 focus:shadow"
        >
          Skip to main content
        </a>
        <main id="main">{children}</main>
      </body>
    </html>
  );
}
