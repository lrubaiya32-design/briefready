// Regenerates the bundled "Try a demo" results from a running BriefReady server
// that has a Gemini key (e.g. `npm run build && npx next start -p 3200`).
//
//   node scripts/make-demo.mjs http://localhost:3200
//
// Writes src/lib/demo/*.json. The results are real AI output, checked by the same
// code as live results; the unit tests validate them against the Analysis schema.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = process.argv[2] ?? "http://localhost:3200";
const outDir = path.join(root, "src", "lib", "demo");

const samplesSrc = await readFile(path.join(root, "src", "lib", "samples.ts"), "utf8");
function sample(label) {
  const i = samplesSrc.indexOf(`label: "${label}"`);
  const m = samplesSrc.slice(i).match(/text:\s*(["`])([\s\S]*?)\1,/);
  if (!m) throw new Error(`sample not found: ${label}`);
  return m[2];
}

async function analyse(text) {
  const res = await fetch(`${base}/api/analyse`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`analyse failed: ${res.status} ${data?.error?.message}`);
  if (data.mode !== "ai") throw new Error("The server is in demo mode: start it with a Gemini key.");
  return data;
}

async function readImage(file) {
  const form = new FormData();
  form.append("file", new Blob([await readFile(file)], { type: "image/png" }), path.basename(file));
  const res = await fetch(`${base}/api/read-file`, { method: "POST", body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(`read-file failed: ${res.status} ${data?.error?.message}`);
  return data.text;
}

await mkdir(outDir, { recursive: true });
const jobs = [
  ["en", () => sample("Client email")],
  ["hi", () => sample("Hindi request")],
  ["bn", () => sample("Bengali request")],
  ["screenshot", () => readImage(path.join(root, "public", "demo", "chat-screenshot.png"))],
];
for (const [id, getText] of jobs) {
  const t0 = Date.now();
  const text = await getText();
  const analysis = await analyse(text);
  await writeFile(path.join(outDir, `${id}.json`), JSON.stringify(analysis, null, 2) + "\n");
  console.log(
    `${id}: ${((Date.now() - t0) / 1000).toFixed(1)}s, type ${analysis.projectType}, ` +
      `${analysis.confirmed.length} confirmed, ${analysis.unclear.length} unclear, ${analysis.missing.length} missing`,
  );
}
