import { connection } from "next/server";
import BriefReadyApp from "@/components/BriefReadyApp";
import { isMockMode } from "@/lib/config";

export default async function Home() {
  // Read the env at request time (not build time) so adding the key on
  // Vercel takes effect without code changes. Only a boolean reaches the browser.
  await connection();
  return <BriefReadyApp demoMode={isMockMode()} />;
}
