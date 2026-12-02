import type { CaseData, Chart, Inventory, Manifest, SourceMode, WorklistRow } from "./types";

/** Deployment base path ("/" locally and on Netlify, "/same-scan/" on GitHub Pages). */
export const BASE = import.meta.env.BASE_URL;
export const caseArtifactUrl = (name: string) => `${BASE}case/${name}?v=${__CASE_VERSION__}`;

/* ------------------------------------------------------------------ */
/* FHIR helpers                                                        */
/* ------------------------------------------------------------------ */
type AnyRes = Record<string, any>;

function resources(bundle: AnyRes, type: string): AnyRes[] {
  return (bundle.entry ?? []).map((e: AnyRes) => e.resource).filter((r: AnyRes) => r?.resourceType === type);
}

export function parseChart(bundle: AnyRes, manifest: Manifest): Chart {
  const pt = resources(bundle, "Patient")[0];
  const name = pt ? `${(pt.name?.[0]?.family ?? "").toUpperCase()}, ${(pt.name?.[0]?.given ?? []).join(" ").toUpperCase()}` : manifest.patient.display;
  const sr = resources(bundle, "ServiceRequest")[0];
  const dr = resources(bundle, "DiagnosticReport")[0];
  const img = resources(bundle, "ImagingStudy")[0];
  return {
    patient: {
      name,
      mrn: pt?.identifier?.[0]?.value ?? manifest.patient.id,
      dob: pt?.birthDate ?? manifest.patient.birthDate,
      sex: (pt?.gender ?? "male") === "male" ? "M" : "F",
      age: manifest.patient.age,
    },
    allergies: resources(bundle, "AllergyIntolerance").map((a) => a.code?.text ?? "Unknown"),
    conditions: resources(bundle, "Condition").map((c) => ({
      text: c.code?.text ?? "",
      code: c.code?.coding?.[0]?.code ?? "",
      onset: c.onsetDateTime ?? "",
    })),
    meds: resources(bundle, "MedicationStatement").map((m) => m.medicationCodeableConcept?.text ?? ""),
    labs: resources(bundle, "Observation").map((o) => ({
      name: o.code?.text ?? "",
      value: String(o.valueQuantity?.value ?? ""),
      unit: o.valueQuantity?.unit ?? "",
      range: o.referenceRange?.[0]?.text ?? "",
    })),
    order: sr
      ? {
          text: sr.code?.text ?? "",
          cpt: sr.code?.coding?.[0]?.code ?? "",
          reason: sr.reasonCode?.[0]?.text ?? "",
          requester: sr.requester?.display ?? "",
          authoredOn: (sr.authoredOn ?? "").slice(0, 10),
          accession: sr.identifier?.[0]?.value ?? "",
        }
      : null,
    prior: dr
      ? {
          title: dr.code?.text ?? "",
          date: (dr.effectiveDateTime ?? "").slice(0, 10),
          performer: dr.performer?.[0]?.display ?? "",
          conclusion: dr.conclusion ?? "",
        }
      : null,
    imagingStudy: img
      ? {
          description: img.description ?? "",
          started: (img.started ?? "").slice(0, 10),
          instances: img.numberOfInstances ?? 0,
          uid: manifest.study.StudyInstanceUID,
        }
      : null,
  };
}

/* ------------------------------------------------------------------ */
/* DICOMweb (QIDO) helpers used in live SIIM mode                      */
/* ------------------------------------------------------------------ */
const QIDO_HEADERS = { Accept: "application/dicom+json" };
const tag = (o: any, t: string) => o?.[t]?.Value?.[0];
const pn = (o: any, t: string) => tag(o, t)?.Alphabetic ?? "";

async function qido(path: string): Promise<any[] | null> {
  try {
    const r = await fetch(`/siim/dicomweb/${path}`, { headers: QIDO_HEADERS });
    if (!r.ok) return null;
    if (r.status === 204) return [];
    return await r.json();
  } catch {
    return null;
  }
}

/** Live mode only when our injected study actually exists on the SIIM archive. */
export async function detectSource(manifest: Manifest): Promise<SourceMode> {
  if (!import.meta.env.DEV) return "local";
  const res = await qido(`studies?StudyInstanceUID=${manifest.study.StudyInstanceUID}`);
  return res && res.length > 0 ? "siim" : "local";
}

export async function buildImageIds(manifest: Manifest, mode: SourceMode): Promise<string[]> {
  if (mode === "siim") {
    const s = manifest.study;
    const inst = await qido(`studies/${s.StudyInstanceUID}/series/${s.SeriesInstanceUID}/instances`);
    if (inst && inst.length > 0) {
      return inst
        .map((i) => ({ sop: tag(i, "00080018") as string, n: Number(tag(i, "00200013") ?? 0) }))
        .sort((a, b) => a.n - b.n)
        .map(
          (i) =>
            `wadors:/siim/dicomweb/studies/${s.StudyInstanceUID}/series/${s.SeriesInstanceUID}/instances/${i.sop}/frames/1`
        );
    }
  }
  return manifest.files
    .slice()
    .sort((a, b) => a.instanceNumber - b.instanceNumber)
    .map((f) => `wadouri:${BASE}case/dicom/${f.name}?v=${f.sha256}`);
}

/** Live worklist: real studies on the shared archive, with our injected case among them. */
export async function buildWorklist(manifest: Manifest, mode: SourceMode): Promise<WorklistRow[]> {
  if (mode === "siim") {
    const studies = await qido(`studies?limit=12&includefield=00081030&includefield=00080061&includefield=00080020&includefield=00080030`);
    if (studies && studies.length > 0) {
      const rows: WorklistRow[] = studies.map((st) => {
        const uidV = tag(st, "0020000D");
        const isIndex = uidV === manifest.study.StudyInstanceUID;
        const date = (tag(st, "00080020") ?? "") as string;
        const time = ((tag(st, "00080030") ?? "") as string).slice(0, 4);
        return {
          patient: isIndex ? manifest.patient.display : pn(st, "00100010") || "UNKNOWN",
          mrn: tag(st, "00100020") ?? "-",
          accession: tag(st, "00080050") ?? "-",
          exam: tag(st, "00081030") ?? tag(st, "00080061") ?? "STUDY",
          datetime: date ? `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)} ${time.slice(0, 2)}:${time.slice(2, 4)}` : "-",
          priors: isIndex ? 1 : 0,
          status: "Unread",
          index: isIndex,
        };
      });
      // injected case must be present even if paging missed it
      if (!rows.some((r) => r.index)) {
        rows.splice(2, 0, manifest.worklist.find((w) => w.index)!);
      }
      return rows;
    }
  }
  return manifest.worklist;
}

/* ------------------------------------------------------------------ */
/* Top-level case loader                                               */
/* ------------------------------------------------------------------ */
export async function loadCase(): Promise<CaseData> {
  const artifact = async (name: string) => {
    const response = await fetch(caseArtifactUrl(name));
    if (!response.ok) throw new Error(`Could not load ${name}: HTTP ${response.status}`);
    return response.json();
  };
  const [manifest, inventory, fhir] = (await Promise.all([
    artifact("manifest.json"),
    artifact("inventory.json"),
    artifact("fhir.json"),
  ])) as [Manifest, Inventory, any];
  if (manifest.files.some(f => !/^[a-f0-9]{64}$/.test(f.sha256))) {
    throw new Error("The image manifest contains an invalid SHA-256 hash.");
  }
  const hashBytes = Uint8Array.from(manifest.files.map(f => f.sha256).join("").match(/../g) ?? [], h => parseInt(h, 16));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", hashBytes));
  const seriesHash = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
  if (seriesHash !== inventory.packageHash) {
    throw new Error("The inventory and image manifest do not match. Reload to retrieve a consistent packet.");
  }

  const mode = await detectSource(manifest);
  const [imageIds, worklist] = await Promise.all([buildImageIds(manifest, mode), buildWorklist(manifest, mode)]);

  return { manifest, inventory, fhir, chart: parseChart(fhir, manifest), mode, imageIds, worklist };
}
