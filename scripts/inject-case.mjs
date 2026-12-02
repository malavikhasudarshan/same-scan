/**
 * Injects the replicated case into the SIIM hackathon archive:
 *   - STOW-RS: uploads all DICOM instances from public/case/dicom/
 *   - FHIR R4: upserts Patient / ServiceRequest / DiagnosticReport / ImagingStudy
 *
 * Needs SIIM_API_KEY in .env (key is sent as the `apikey` header, per SIIM docs).
 * The SIIM server resets daily at 3:00 AM US Eastern — re-run after each reset.
 * Respects limits: sequential uploads in small batches, honours Retry-After on 429.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const BASE = "https://hackathon.siim.org";

/* minimal .env loader (no dependency) */
function loadEnv() {
  const p = join(ROOT, ".env");
  if (!existsSync(p)) return {};
  return Object.fromEntries(
    readFileSync(p, "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#") && l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
  );
}
const KEY = process.env.SIIM_API_KEY ?? loadEnv().SIIM_API_KEY;
if (!KEY) {
  console.error("No SIIM_API_KEY found in environment or .env — nothing injected.");
  process.exit(1);
}

async function request(url, options, attempt = 0) {
  const res = await fetch(url, { ...options, headers: { apikey: KEY, ...(options.headers ?? {}) } });
  if (res.status === 429 && attempt < 5) {
    const wait = Number(res.headers.get("Retry-After") ?? 2);
    console.log(`  429 — waiting ${wait}s…`);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return request(url, options, attempt + 1);
  }
  return res;
}

/* ---------------- STOW-RS ---------------- */
const dicomDir = join(ROOT, "public", "case", "dicom");
const files = readdirSync(dicomDir).filter((f) => f.endsWith(".dcm")).sort();
if (files.length === 0) {
  console.error("No DICOM files — run `npm run fetch-case` first.");
  process.exit(1);
}
console.log(`STOW-RS: uploading ${files.length} instances in batches…`);

const BOUNDARY = "----blindedread" + Date.now();
const BATCH = 20;
for (let i = 0; i < files.length; i += BATCH) {
  const batch = files.slice(i, i + BATCH);
  const parts = [];
  for (const f of batch) {
    parts.push(Buffer.from(`--${BOUNDARY}\r\nContent-Type: application/dicom\r\n\r\n`));
    parts.push(readFileSync(join(dicomDir, f)));
    parts.push(Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${BOUNDARY}--`));
  const body = Buffer.concat(parts);
  const res = await request(`${BASE}/dicomweb/studies`, {
    method: "POST",
    headers: {
      "Content-Type": `multipart/related; type="application/dicom"; boundary=${BOUNDARY}`,
      Accept: "application/dicom+json",
    },
    body,
  });
  if (!res.ok) {
    console.error(`  batch ${i / BATCH + 1}: HTTP ${res.status} — ${(await res.text()).slice(0, 300)}`);
    process.exit(1);
  }
  console.log(`  batch ${i / BATCH + 1}/${Math.ceil(files.length / BATCH)} OK (${batch.length} instances)`);
}

/* ---------------- FHIR R4 ---------------- */
console.log("FHIR R4: upserting chart resources…");
const bundle = JSON.parse(readFileSync(join(ROOT, "public", "case", "fhir.json"), "utf8"));
for (const { resource } of bundle.entry) {
  const res = await request(`${BASE}/fhir-r4/${resource.resourceType}/${resource.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/fhir+json", Accept: "application/fhir+json" },
    body: JSON.stringify(resource),
  });
  console.log(`  ${resource.resourceType}/${resource.id}: HTTP ${res.status}`);
}

const manifest = JSON.parse(readFileSync(join(ROOT, "public", "case", "manifest.json"), "utf8"));
console.log(`\nInjected study ${manifest.study.StudyInstanceUID}`);
console.log("Restart `npm run dev` (or reload) — the app auto-detects the study on SIIM and switches to LIVE mode.");
