/**
 * Blinded-case generator.
 *
 * Produces a fully synthetic "replicated case" package under public/case/:
 *   - dicom/CT.####.dcm   : 120-slice chest CT, DICOM Part 10 (Explicit VR LE)
 *                           with a subtle 7 mm ground-glass nodule, right upper lobe
 *   - fhir.json           : FHIR R4 Bundle (Patient, Conditions, Meds, Labs,
 *                           ServiceRequest order, prior-CXR DiagnosticReport, ImagingStudy)
 *   - order.hl7           : HL7 v2 ORM^O01 order message
 *   - audit-log.txt       : synthetic PACS/RIS access-log excerpt
 *   - inventory.json      : signed case inventory w/ SHA-256 checksums + unrecovered items
 *   - manifest.json       : UIDs, file list, nodule coordinates (for demo reveal overlay)
 *
 * All data is synthetic. No PHI.
 */
import dcmjs from "dcmjs";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const { DicomMetaDictionary, DicomDict } = dcmjs.data;

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", "public", "case");
const DICOM_OUT = join(OUT, "dicom");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(DICOM_OUT, { recursive: true });

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */
const NX = 256, NY = 256, NZ = 120;
const FOV_MM = 360;                       // field of view
const PX_MM = FOV_MM / NX;                // 1.40625 mm/px
const SLICE_MM = 2.5;                     // slice thickness / spacing

/* Deterministic PRNG (mulberry32) */
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = prng(20211012);
const gauss = () => {
  // Box-Muller
  const u = Math.max(rand(), 1e-9), v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smooth = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/* Normalized coords: u in [-1,1] (image left = patient RIGHT),
   v in [-1,1] (top = anterior), zf in [0,1] (apex -> base). */
const U = (x) => (x / (NX - 1)) * 2 - 1;
const V = (y) => (y / (NY - 1)) * 2 - 1;

function bodyRadii(zf) {
  const g = Math.sin(Math.PI * clamp(zf * 1.1 + 0.08, 0, 1)) ** 0.5;
  return { rx: 0.62 + 0.24 * g, ry: 0.44 + 0.18 * g, cv: 0.04 };
}

function lungFactor(zf) {
  return Math.sin(Math.PI * clamp((zf - 0.03) / 0.94, 0, 1)) ** 0.55;
}

/** Inside-lung test, also used by the vessel walker. side: -1 right lung (image left), +1 left lung */
function inLung(u, v, zf, side) {
  const L = lungFactor(zf);
  if (L <= 0.02) return false;
  const cu = side * (0.36 + 0.05 * L);
  const cv = 0.05;
  const rx = 0.285 * L, ry = 0.43 * L;
  const du = (u - cu) / rx, dv = (v - cv) / ry;
  if (du * du + dv * dv > 1) return false;
  // carve heart out of medial/anterior left lung (and a little right)
  if (zf > 0.45) {
    const h = smooth(0.45, 0.62, zf) * (1 - smooth(0.92, 1.0, zf));
    const hd = ((u - 0.13) / (0.27 * h + 1e-6)) ** 2 + ((v - 0.12) / (0.23 * h + 1e-6)) ** 2;
    if (h > 0.05 && hd < 1) return false;
  }
  return true;
}

function inHeart(u, v, zf) {
  if (zf <= 0.45) return false;
  const h = smooth(0.45, 0.62, zf) * (1 - smooth(0.92, 1.0, zf));
  if (h < 0.05) return false;
  return ((u - 0.13) / (0.27 * h)) ** 2 + ((v - 0.12) / (0.23 * h)) ** 2 < 1;
}

/* ------------------------------------------------------------------ */
/* Pass 1: analytic anatomy                                            */
/* ------------------------------------------------------------------ */
console.log("Pass 1/4: anatomy…");
const vol = new Int16Array(NX * NY * NZ).fill(-1000);

// Rib angular positions (per side), rotate slightly with z to suggest oblique course
const ribAngles = Array.from({ length: 9 }, (_, k) => 0.35 + k * 0.30);

for (let z = 0; z < NZ; z++) {
  const zf = z / (NZ - 1);
  const { rx, ry, cv } = bodyRadii(zf);
  for (let y = 0; y < NY; y++) {
    const v = V(y);
    for (let x = 0; x < NX; x++) {
      const u = U(x);
      const i = z * NX * NY + y * NX + x;

      // CT table
      if (v > 0.80 && v < 0.86 && Math.abs(u) < 0.62) { vol[i] = -400; continue; }

      const e = (u / rx) ** 2 + ((v - cv) / ry) ** 2;
      if (e > 1) continue; // air outside

      // body: subcutaneous fat shell, muscle/soft tissue core
      let hu = e > 0.80 ? -85 : 35;

      // lungs
      const rightL = inLung(u, v, zf, -1);
      const leftL = inLung(u, v, zf, +1);
      if (rightL || leftL) hu = -868;

      // heart / mediastinal soft tissue
      if (inHeart(u, v, zf)) hu = 42;

      // ascending + descending aorta
      if (zf > 0.32 && zf < 0.62 && (u - 0.06) ** 2 + (v + 0.10) ** 2 < 0.07 ** 2) hu = 55;
      if (zf > 0.30 && (u - 0.11) ** 2 + (v - 0.33) ** 2 < 0.055 ** 2) hu = 55;

      // vertebral body + canal + spinous process
      const sd = u * u + (v - 0.46) ** 2;
      if (sd < 0.13 ** 2) hu = sd > 0.105 ** 2 ? 650 : 240;
      if (u * u + (v - 0.46) ** 2 < 0.045 ** 2) hu = 30; // canal/cord
      if (Math.abs(u) < 0.025 && v > 0.58 && v < 0.72) hu = 550;

      // sternum
      if (zf > 0.18 && zf < 0.78 && Math.abs(u) < 0.075 && v > cv - ry + 0.03 && v < cv - ry + 0.095) hu = 380;

      // ribs
      for (const a0 of ribAngles) {
        const a = a0 + zf * 0.9;
        if (a > Math.PI * 0.97) continue;
        for (const s of [-1, 1]) {
          const ru = s * Math.sin(a) * (rx - 0.075);
          const rv = cv - Math.cos(a) * (ry - 0.07);
          if ((u - ru) ** 2 + (v - rv) ** 2 < 0.030 ** 2) hu = 620;
        }
      }

      // trachea -> carina -> mainstem bronchi
      if (zf < 0.40) {
        if ((u - 0.01) ** 2 + (v + 0.02) ** 2 < 0.048 ** 2) hu = -995;
      } else if (zf < 0.55) {
        const t = smooth(0.40, 0.55, zf);
        for (const s of [-1, 1]) {
          const bu = 0.01 + s * 0.11 * t, bv = -0.02 + 0.06 * t;
          if ((u - bu) ** 2 + (v - bv) ** 2 < (0.042 - 0.012 * t) ** 2) hu = -992;
        }
      }

      vol[i] = hu;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Pass 2: pulmonary vessels (3-D random-walk branches from each hilum)*/
/* ------------------------------------------------------------------ */
console.log("Pass 2/4: vessels…");
function paintSphere(umm, vmm, zmm, rMm, hu) {
  const x0 = umm / (FOV_MM / 2), y0 = vmm / (FOV_MM / 2);
  const cx = ((x0 + 1) / 2) * (NX - 1), cy = ((y0 + 1) / 2) * (NY - 1), cz = zmm / SLICE_MM;
  const rEff = Math.max(rMm, 1.15);          // keep peripheral vessels above voxel size
  const rp = rEff / PX_MM, rz = rEff / SLICE_MM;
  for (let z = Math.max(0, Math.floor(cz - rz - 1)); z <= Math.min(NZ - 1, Math.ceil(cz + rz + 1)); z++) {
    for (let y = Math.max(0, Math.floor(cy - rp - 1)); y <= Math.min(NY - 1, Math.ceil(cy + rp + 1)); y++) {
      for (let x = Math.max(0, Math.floor(cx - rp - 1)); x <= Math.min(NX - 1, Math.ceil(cx + rp + 1)); x++) {
        // compress z-distance: emulates partial-volume fattening of in-plane cross-sections
        const dMm = Math.hypot((x - cx) * PX_MM, (y - cy) * PX_MM, (z - cz) * SLICE_MM * 0.55);
        const i = z * NX * NY + y * NX + x;
        if (vol[i] > -500) continue;            // only paint inside aerated lung
        if (dMm <= rEff) vol[i] = Math.max(vol[i], hu);
        else if (dMm <= rEff + 1.2) {
          const w = 1 - (dMm - rEff) / 1.2;
          vol[i] = Math.max(vol[i], Math.round(-868 + (hu + 868) * w * 0.8));
        }
      }
    }
  }
}

function walkBranch(side, start, dir, radiusMm, depth) {
  let [u, v, zf] = start;
  let [du, dv, dz] = dir;
  let r = radiusMm;
  const hilumU = side * 0.17, hilumV = 0.07, hilumZ = 0.47;
  for (let step = 0; step < 320 && r > 0.5; step++) {
    const umm = u * (FOV_MM / 2), vmm = v * (FOV_MM / 2), zmm = zf * (NZ - 1) * SLICE_MM;
    if (!inLung(u, v, zf, side) && step > 4) break;
    paintSphere(umm, vmm, zmm, r, Math.round(10 - r * 8));
    // advance ~1.3 mm: small jitter + persistent radial drift away from the hilum
    const stepMm = 1.3;
    const ru = u - hilumU, rv = v - hilumV, rz2 = (zf - hilumZ) * 1.6;
    const rn = Math.hypot(ru, rv, rz2) || 1;
    du += (rand() - 0.5) * 0.15 + (ru / rn) * 0.07;
    dv += (rand() - 0.5) * 0.15 + (rv / rn) * 0.07;
    dz += (rand() - 0.5) * 0.08 + (rz2 / rn) * 0.05;
    const n = Math.hypot(du, dv, dz) || 1;
    du /= n; dv /= n; dz /= n;
    u += (du * stepMm) / (FOV_MM / 2);
    v += (dv * stepMm) / (FOV_MM / 2);
    zf += (dz * stepMm) / ((NZ - 1) * SLICE_MM);
    r *= 0.990;
    if (depth < 4 && rand() < 0.05) {
      walkBranch(side, [u, v, zf], [du + (rand() - 0.5), dv + (rand() - 0.5), dz + (rand() - 0.5) * 0.6], r * 0.7, depth + 1);
    }
  }
}

for (const side of [-1, 1]) {
  const hilumU = side * 0.17, hilumV = 0.07;
  for (let b = 0; b < 40; b++) {
    const toward = b % 2 === 0 ? 1 : -1; // alternate cranial/caudal
    walkBranch(
      side,
      [hilumU + (rand() - 0.5) * 0.05, hilumV + (rand() - 0.5) * 0.10, 0.42 + rand() * 0.16],
      [side * (0.3 + rand() * 0.7), (rand() - 0.5) * 1.2, toward * (0.5 + rand() * 1.0)],
      1.8 + rand() * 1.6,
      0
    );
  }
}

/* ------------------------------------------------------------------ */
/* Pass 3: the finding — subtle ground-glass nodule, right upper lobe  */
/* ------------------------------------------------------------------ */
console.log("Pass 3/4: nodule…");
const NODULE = {
  u: -0.43, v: -0.16, zf: 0.27,       // anterior right upper lobe
  radiusMm: 3.5,                       // 7 mm GGN
  peakHu: -510,                        // ground-glass: faint against -868 lung
};
const noduleVoxel = (() => {
  const cx = ((NODULE.u + 1) / 2) * (NX - 1);
  const cy = ((NODULE.v + 1) / 2) * (NY - 1);
  const cz = NODULE.zf * (NZ - 1);
  for (let z = 0; z < NZ; z++) for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const dMm = Math.hypot((x - cx) * PX_MM, (y - cy) * PX_MM, (z - cz) * SLICE_MM);
    if (dMm > NODULE.radiusMm + 2) continue;
    const i = z * NX * NY + y * NX + x;
    if (vol[i] > -500) continue;                          // ground-glass spares vessels
    const w = Math.exp(-((dMm / NODULE.radiusMm) ** 2) * 1.6);
    vol[i] = Math.round(vol[i] + (NODULE.peakHu - vol[i]) * clamp(w, 0, 1));
  }
  return {
    col: Math.round(cx), row: Math.round(cy),
    centerSlice: Math.round(cz),
    sliceStart: Math.max(0, Math.round(cz - NODULE.radiusMm / SLICE_MM)),
    sliceEnd: Math.min(NZ - 1, Math.round(cz + NODULE.radiusMm / SLICE_MM)),
    radiusPx: NODULE.radiusMm / PX_MM,
  };
})();

/* ------------------------------------------------------------------ */
/* Pass 4: noise                                                       */
/* ------------------------------------------------------------------ */
console.log("Pass 4/4: noise…");
for (let i = 0; i < vol.length; i++) {
  const hu = vol[i];
  if (hu <= -999) { vol[i] = clamp(Math.round(hu + gauss() * 4), -1024, 3071); continue; }
  const sigma = hu < -500 ? 30 : hu > 150 ? 40 : 16;
  vol[i] = clamp(Math.round(hu + gauss() * sigma), -1024, 3071);
}

/* ------------------------------------------------------------------ */
/* DICOM writing                                                       */
/* ------------------------------------------------------------------ */
console.log("Writing DICOM…");
const uid = () => DicomMetaDictionary.uid();
const StudyInstanceUID = uid();
const SeriesInstanceUID = uid();
const FrameOfReferenceUID = uid();

const PATIENT = {
  name: "CARTER^JAMES^R",
  display: "CARTER, JAMES R",
  id: "MRN-884120",
  birthDate: "19590314",
  birthDateIso: "1959-03-14",
  sex: "M",
  ageAtStudy: "062Y",
};
const STUDY = {
  date: "20211012",
  time: "143207",
  dateIso: "2021-10-12",
  accession: "RAD-21-088431",
  description: "CT CHEST WO CONTRAST",
  seriesDescription: "CHEST 2.5mm AXIAL LUNG",
  referring: "NGUYEN^PETER^MD",
  institution: "GENERAL HOSPITAL",
};

const sha256 = (buf) => createHash("sha256").update(Buffer.from(buf)).digest("hex");
const files = [];

for (let z = 0; z < NZ; z++) {
  const SOPInstanceUID = uid();
  const pixels = new Uint16Array(NX * NY);
  for (let p = 0; p < NX * NY; p++) pixels[p] = vol[z * NX * NY + p] + 1024;

  const dataset = {
    SOPClassUID: "1.2.840.10008.5.1.4.1.1.2",
    SOPInstanceUID,
    PatientName: PATIENT.name,
    PatientID: PATIENT.id,
    PatientBirthDate: PATIENT.birthDate,
    PatientSex: PATIENT.sex,
    PatientAge: PATIENT.ageAtStudy,
    StudyInstanceUID,
    SeriesInstanceUID,
    FrameOfReferenceUID,
    StudyID: "1",
    SeriesNumber: "2",
    InstanceNumber: String(z + 1),
    StudyDate: STUDY.date,
    SeriesDate: STUDY.date,
    AcquisitionDate: STUDY.date,
    ContentDate: STUDY.date,
    StudyTime: STUDY.time,
    SeriesTime: STUDY.time,
    AcquisitionTime: STUDY.time,
    ContentTime: STUDY.time,
    AccessionNumber: STUDY.accession,
    ReferringPhysicianName: STUDY.referring,
    InstitutionName: STUDY.institution,
    StudyDescription: STUDY.description,
    SeriesDescription: STUDY.seriesDescription,
    Modality: "CT",
    Manufacturer: "SYNTHETIC",
    ManufacturerModelName: "CASE-REPLICATOR-1",
    BodyPartExamined: "CHEST",
    PatientPosition: "HFS",
    KVP: "120",
    XRayTubeCurrent: "180",
    ConvolutionKernel: "LUNG",
    SliceThickness: String(SLICE_MM),
    SpacingBetweenSlices: String(SLICE_MM),
    ImagePositionPatient: [String(-FOV_MM / 2), String(-FOV_MM / 2), String(-(z * SLICE_MM).toFixed(2))],
    ImageOrientationPatient: ["1", "0", "0", "0", "1", "0"],
    PixelSpacing: [String(PX_MM), String(PX_MM)],
    SamplesPerPixel: 1,
    PhotometricInterpretation: "MONOCHROME2",
    Rows: NY,
    Columns: NX,
    BitsAllocated: 16,
    BitsStored: 16,
    HighBit: 15,
    PixelRepresentation: 0,
    RescaleIntercept: "-1024",
    RescaleSlope: "1",
    RescaleType: "HU",
    WindowCenter: "-600",
    WindowWidth: "1500",
    ImageType: ["ORIGINAL", "PRIMARY", "AXIAL"],
    PixelData: pixels.buffer,
    _vrMap: { PixelData: "OW" },
    _meta: {
      FileMetaInformationVersion: { Value: [new Uint8Array([0, 1]).buffer], vr: "OB" },
      MediaStorageSOPClassUID: "1.2.840.10008.5.1.4.1.1.2",
      MediaStorageSOPInstanceUID: SOPInstanceUID,
      TransferSyntaxUID: "1.2.840.10008.1.2.1",
      ImplementationClassUID: "1.2.826.0.1.3680043.10.1134.1",
      ImplementationVersionName: "BLINDED-READ-01",
    },
  };

  const meta = DicomMetaDictionary.denaturalizeDataset(dataset._meta);
  const dict = new DicomDict(meta);
  const { _meta, ...rest } = dataset;
  dict.dict = DicomMetaDictionary.denaturalizeDataset(rest);
  const part10 = Buffer.from(dict.write());
  const name = `CT.${String(z + 1).padStart(4, "0")}.dcm`;
  writeFileSync(join(DICOM_OUT, name), part10);
  files.push({ name, sopInstanceUID: SOPInstanceUID, instanceNumber: z + 1, sha256: sha256(part10), bytes: part10.length });
}

/* ------------------------------------------------------------------ */
/* FHIR R4 bundle                                                      */
/* ------------------------------------------------------------------ */
console.log("Writing FHIR / HL7 / inventory…");
const PT_ID = "blinded-case-r0147";
const fhir = {
  resourceType: "Bundle",
  type: "collection",
  entry: [
    {
      resource: {
        resourceType: "Patient", id: PT_ID,
        identifier: [{ system: "urn:oid:2.16.840.1.113883.19.5", value: PATIENT.id }],
        name: [{ family: "Carter", given: ["James", "R"] }],
        gender: "male", birthDate: PATIENT.birthDateIso,
      },
    },
    {
      resource: {
        resourceType: "AllergyIntolerance", id: "allergy-1",
        clinicalStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical", code: "active" }] },
        code: { text: "Penicillin" }, patient: { reference: `Patient/${PT_ID}` },
        reaction: [{ manifestation: [{ text: "Hives" }], severity: "moderate" }],
      },
    },
    ...[
      ["cond-1", "I10", "Essential hypertension", "2014-06-02"],
      ["cond-2", "E78.5", "Hyperlipidemia", "2016-01-19"],
      ["cond-3", "J44.9", "COPD, mild", "2018-09-30"],
      ["cond-4", "K21.9", "Gastro-esophageal reflux disease", "2012-04-11"],
    ].map(([id, code, text, onset]) => ({
      resource: {
        resourceType: "Condition", id,
        clinicalStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-clinical", code: "active" }] },
        code: { coding: [{ system: "http://hl7.org/fhir/sid/icd-10-cm", code }], text },
        subject: { reference: `Patient/${PT_ID}` }, onsetDateTime: onset,
      },
    })),
    ...[
      ["med-1", "Lisinopril 20 mg PO daily"],
      ["med-2", "Atorvastatin 40 mg PO nightly"],
      ["med-3", "Albuterol HFA 90 mcg, 2 puffs PRN"],
      ["med-4", "Omeprazole 20 mg PO daily"],
    ].map(([id, text]) => ({
      resource: {
        resourceType: "MedicationStatement", id, status: "active",
        medicationCodeableConcept: { text }, subject: { reference: `Patient/${PT_ID}` },
      },
    })),
    ...[
      ["obs-1", "6690-2", "WBC", 7.4, "10*3/uL", "4.5–11.0"],
      ["obs-2", "718-7", "Hemoglobin", 14.1, "g/dL", "13.5–17.5"],
      ["obs-3", "2160-0", "Creatinine", 0.98, "mg/dL", "0.7–1.3"],
      ["obs-4", "2345-7", "Glucose", 104, "mg/dL", "70–110"],
      ["obs-5", "2093-3", "Total cholesterol", 182, "mg/dL", "<200"],
      ["obs-6", "33914-3", "eGFR", 84, "mL/min/1.73m2", ">60"],
    ].map(([id, loinc, text, value, unit, range]) => ({
      resource: {
        resourceType: "Observation", id, status: "final",
        code: { coding: [{ system: "http://loinc.org", code: loinc }], text },
        subject: { reference: `Patient/${PT_ID}` },
        effectiveDateTime: "2021-10-05T09:41:00Z",
        valueQuantity: { value, unit },
        referenceRange: [{ text: range }],
      },
    })),
    {
      resource: {
        resourceType: "ServiceRequest", id: "order-ct-chest", status: "completed", intent: "order",
        code: { coding: [{ system: "http://www.ama-assn.org/go/cpt", code: "71250", display: "CT CHEST WO CONTRAST" }], text: STUDY.description },
        subject: { reference: `Patient/${PT_ID}` },
        authoredOn: "2021-10-05T12:30:45Z",
        requester: { display: "Peter Nguyen, MD (Pulmonology)" },
        reasonCode: [{ text: "Persistent cough x6 weeks; 30 pack-year former smoker. Evaluate." }],
        identifier: [{ system: "urn:ehr:accession", value: STUDY.accession }],
      },
    },
    {
      resource: {
        resourceType: "DiagnosticReport", id: "prior-cxr-2020", status: "final",
        code: { coding: [{ system: "http://loinc.org", code: "30745-4" }], text: "XR CHEST 2 VIEWS" },
        subject: { reference: `Patient/${PT_ID}` },
        effectiveDateTime: "2020-03-18T10:12:00Z", issued: "2020-03-18T11:02:00Z",
        performer: [{ display: "A. Okafor, MD (Radiology)" }],
        conclusion:
          "FINDINGS: The lungs are clear. No focal consolidation, pleural effusion, or pneumothorax. " +
          "Cardiomediastinal silhouette is within normal limits. Degenerative changes of the thoracic spine. " +
          "IMPRESSION: No acute cardiopulmonary abnormality.",
      },
    },
    {
      resource: {
        resourceType: "ImagingStudy", id: "imaging-study-index", status: "available",
        subject: { reference: `Patient/${PT_ID}` },
        started: `${STUDY.dateIso}T14:32:07Z`,
        identifier: [
          { system: "urn:dicom:uid", value: `urn:oid:${StudyInstanceUID}` },
          { system: "urn:ehr:accession", value: STUDY.accession },
        ],
        modality: [{ system: "http://dicom.nema.org/resources/ontology/DCM", code: "CT" }],
        description: STUDY.description,
        numberOfSeries: 1, numberOfInstances: NZ,
        series: [{
          uid: SeriesInstanceUID, number: 2,
          modality: { system: "http://dicom.nema.org/resources/ontology/DCM", code: "CT" },
          description: STUDY.seriesDescription, numberOfInstances: NZ,
          bodySite: { display: "Chest" },
        }],
      },
    },
  ],
};
writeFileSync(join(OUT, "fhir.json"), JSON.stringify(fhir, null, 2));

/* HL7 v2 order message */
const hl7 = [
  `MSH|^~\\&|EHR|GENHOSP|RIS|RAD|20211005123045||ORM^O01|MSG000123|P|2.5.1`,
  `PID|1||${PATIENT.id}^^^GENHOSP^MR||${PATIENT.name}||${PATIENT.birthDate}|${PATIENT.sex}`,
  `PV1|1|O|PULM CLINIC^^01`,
  `ORC|NW|ORD-553201|${STUDY.accession}||SC||^^^20211012143200`,
  `OBR|1|ORD-553201|${STUDY.accession}|71250^CT CHEST WO CONTRAST^C4|||20211012143200|||||||||${STUDY.referring}||||||||CT|||^^^20211012^^R||||Persistent cough x6 weeks; 30 pack-year former smoker`,
].join("\r\n");
writeFileSync(join(OUT, "order.hl7"), hl7);

/* PACS / RIS access-log excerpt */
const audit = [
  "# PACS/RIS access-log excerpt (synthetic) — establishes what was available at time of read",
  "2021-10-12 14:33:51  PACS   RECEIVE  CT  acc=RAD-21-088431  images=120/120  src=CT-SCANNER-03",
  "2021-10-12 14:34:02  RIS    STATUS   acc=RAD-21-088431  -> COMPLETED/UNREAD",
  "2021-10-12 14:34:02  PACS   PREFETCH priors: XR CHEST 2V 2020-03-18 (acc=RAD-20-031222)  OK",
  "2021-10-12 14:34:02  PACS   PREFETCH priors: OUTSIDE CT CHEST 2019 (CD import)  NOT FOUND",
  "2021-10-12 16:41:17  PACS   OPEN     acc=RAD-21-088431  user=rad_reader_07  wks=RDG-WS-12",
  "2021-10-12 16:44:03  RIS    REPORT   acc=RAD-21-088431  status=FINAL  user=rad_reader_07",
].join("\n");
writeFileSync(join(OUT, "audit-log.txt"), audit);

/* ------------------------------------------------------------------ */
/* Case inventory + manifest                                           */
/* ------------------------------------------------------------------ */
const now = new Date().toISOString();
const seriesHash = sha256(Buffer.concat(files.map((f) => Buffer.from(f.sha256, "hex"))));

const inventory = {
  case: "VALID-R-0147",
  title: "Replicated read package — CT chest, 2021-10-12",
  generatedAt: now,
  attestation:
    "Each item lists source system, retrieval standard, timestamp, and SHA-256. " +
    "Items that could not be recovered are disclosed. The reviewer package hash below must match the archive copy.",
  packageHash: seriesHash,
  items: [
    { id: "dicom-series", label: "CT chest series (120 instances, 2.5 mm axial)", source: "PACS via DICOMweb WADO-RS", standard: "DICOM PS3.18", retrievedAt: now, sha256: seriesHash, status: "verified" },
    { id: "order", label: "Imaging order ORM^O01 (reason for exam)", source: "RIS interface archive", standard: "HL7 v2.5.1", retrievedAt: now, sha256: sha256(Buffer.from(hl7)), status: "verified" },
    { id: "prior-cxr", label: "Prior report: XR CHEST 2V (2020-03-18)", source: "EHR via FHIR R4 DiagnosticReport", standard: "FHIR R4", retrievedAt: now, sha256: sha256(Buffer.from(JSON.stringify(fhir.entry.find((e) => e.resource.id === "prior-cxr-2020")))), status: "verified" },
    { id: "chart", label: "Chart context at T0 (problems, meds, labs, allergy)", source: "EHR via FHIR R4", standard: "FHIR R4", retrievedAt: now, sha256: sha256(Buffer.from(JSON.stringify(fhir))), status: "verified" },
    { id: "audit", label: "PACS/RIS receipt + access log (availability at T0)", source: "PACS audit trail", standard: "ATNA/syslog export", retrievedAt: now, sha256: sha256(Buffer.from(audit)), status: "verified" },
    { id: "gsps", label: "Saved presentation state / hanging protocol", source: "PACS", standard: "DICOM GSPS", retrievedAt: null, sha256: null, status: "partial", note: "Reader's workstation preset was not archived; default lung/mediastinal presets substituted and disclosed." },
    { id: "outside-prior", label: "Outside CT chest (2019, CD import)", source: "—", standard: "—", retrievedAt: null, sha256: null, status: "missing", note: "Referenced in the 2021 clinical note; never ingested into PACS. Absence disclosed to all parties; also absent for replicated readers." },
  ],
};
writeFileSync(join(OUT, "inventory.json"), JSON.stringify(inventory, null, 2));

const manifest = {
  generatedAt: now,
  patient: { display: PATIENT.display, id: PATIENT.id, birthDate: PATIENT.birthDateIso, sex: PATIENT.sex, age: 62, pseudonym: true },
  study: {
    StudyInstanceUID, SeriesInstanceUID,
    StudyDate: STUDY.date, StudyTime: STUDY.time, dateIso: STUDY.dateIso,
    AccessionNumber: STUDY.accession, StudyDescription: STUDY.description,
    SeriesDescription: STUDY.seriesDescription, Modality: "CT",
    instanceCount: NZ, rows: NY, cols: NX,
    sliceThicknessMm: SLICE_MM, pixelSpacingMm: PX_MM,
    kvp: 120, convolutionKernel: "LUNG",
    referring: "Nguyen, Peter MD", institution: STUDY.institution,
  },
  defaultVoi: { ww: 1500, wl: -600 },
  presets: [
    { name: "Lung", ww: 1500, wl: -600 },
    { name: "Mediastinum", ww: 350, wl: 40 },
    { name: "Bone", ww: 2000, wl: 400 },
  ],
  nodule: {
    ...noduleVoxel,
    description: "7 mm ground-glass nodule, anterior right upper lobe",
  },
  readingContext: {
    reason: "Persistent cough x6 weeks; 30 pack-year former smoker. Evaluate.",
    note:
      "PULMONOLOGY CLINIC — 2021-10-05\n" +
      "62M, former smoker (30 pack-years, quit 2015), presents with persistent dry cough x6 weeks. " +
      "No fever, hemoptysis, or weight loss. Mild COPD on albuterol PRN. Exam: scattered end-expiratory " +
      "wheeze, otherwise clear. Plan: CT chest without contrast; follow up after imaging.\n— P. Nguyen, MD",
  },
  files,
  worklist: [
    { patient: "MORALES, RITA", mrn: "MRN-102938", accession: "RAD-21-088422", exam: "CT ABDOMEN PELVIS W", datetime: "2021-10-12 13:58", priors: 2, status: "Unread" },
    { patient: "KOWALSKI, STAN", mrn: "MRN-558201", accession: "RAD-21-088427", exam: "XR CHEST 2V", datetime: "2021-10-12 14:10", priors: 1, status: "Unread" },
    { patient: "CARTER, JAMES R", mrn: PATIENT.id, accession: STUDY.accession, exam: STUDY.description, datetime: "2021-10-12 14:32", priors: 1, status: "Unread", index: true },
    { patient: "THIBODEAUX, ANNE", mrn: "MRN-773320", accession: "RAD-21-088435", exam: "MR BRAIN WO+W", datetime: "2021-10-12 14:41", priors: 0, status: "Unread" },
    { patient: "OYELARAN, FEMI", mrn: "MRN-469115", accession: "RAD-21-088438", exam: "CT HEAD WO", datetime: "2021-10-12 14:49", priors: 3, status: "Unread" },
    { patient: "BRENNAN, MARGARET", mrn: "MRN-220574", accession: "RAD-21-088441", exam: "US ABDOMEN COMPLETE", datetime: "2021-10-12 15:02", priors: 0, status: "Unread" },
  ],
};
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));

console.log(`Done. ${files.length} DICOM instances -> public/case/dicom/`);
console.log(`StudyInstanceUID: ${StudyInstanceUID}`);
console.log(`Nodule: slices ${noduleVoxel.sliceStart + 1}–${noduleVoxel.sliceEnd + 1} (center ${noduleVoxel.centerSlice + 1}), px(${noduleVoxel.col},${noduleVoxel.row})`);
