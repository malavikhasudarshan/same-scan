/**
 * Shared writer for the replicated-case package (everything except pixel data):
 * FHIR R4 bundle, HL7 v2 order, audit log, checksummed inventory, manifest.
 * Used by fetch-case.mjs (LIDC-IDRI real imaging) and generate-case.mjs (synthetic fallback).
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

export const PATIENT = {
  name: "CARTER^JAMES^R",
  display: "CARTER, JAMES R",
  id: "MRN-884120",
  birthDate: "19590314",
  birthDateIso: "1959-03-14",
  sex: "M",
  ageAtStudy: "062Y",
};

export const STUDY = {
  date: "20211012",
  time: "143207",
  dateIso: "2021-10-12",
  accession: "RAD-21-088431",
  description: "CT CHEST W CONTRAST",
  seriesDescription: "CHEST AXIAL 2.5MM",
  referring: "NGUYEN^PETER^MD",
  institution: "GENERAL HOSPITAL",
};

export const sha256 = (buf) => createHash("sha256").update(Buffer.from(buf)).digest("hex");

/**
 * @param out       output dir (public/case)
 * @param p         {
 *   StudyInstanceUID, SeriesInstanceUID, files,            // [{name, sopInstanceUID, instanceNumber, sha256, bytes}]
 *   geometry: {instanceCount, rows, cols, sliceThicknessMm, pixelSpacingMm, kvp, convolutionKernel},
 *   nodule,                                                 // voxel coords + description
 *   dataSource, extraInventoryItems                         // provenance of the pixel data
 * }
 */
export function writePackage(out, p) {
  const desc = p.studyDescription ?? STUDY.description;
  const cpt = p.contrast === false ? "71250" : "71260";
  const fhir = buildFhir(p, desc, cpt);
  writeFileSync(join(out, "fhir.json"), JSON.stringify(fhir, null, 2));

  const hl7 = [
    `MSH|^~\\&|EHR|GENHOSP|RIS|RAD|20211005123045||ORM^O01|MSG000123|P|2.5.1`,
    `PID|1||${PATIENT.id}^^^GENHOSP^MR||${PATIENT.name}||${PATIENT.birthDate}|${PATIENT.sex}`,
    `PV1|1|O|PULM CLINIC^^01`,
    `ORC|NW|ORD-553201|${STUDY.accession}||SC||^^^20211012143200`,
    `OBR|1|ORD-553201|${STUDY.accession}|${cpt}^${desc}^C4|||20211012143200|||||||||${STUDY.referring}||||||||CT|||^^^20211012^^R||||Persistent cough x6 weeks; 30 pack-year former smoker`,
  ].join("\r\n");
  writeFileSync(join(out, "order.hl7"), hl7);

  const audit = [
    "# FICTIONAL PACS/RIS log for demonstration. Does not establish original availability.",
    "2021-10-12 14:33:51  PACS   RECEIVE  CT  acc=RAD-21-088431  images=" + p.geometry.instanceCount + "/" + p.geometry.instanceCount + "  src=CT-SCANNER-03",
    "2021-10-12 14:34:02  RIS    STATUS   acc=RAD-21-088431  -> COMPLETED/UNREAD",
    "2021-10-12 14:34:02  PACS   PREFETCH priors: XR CHEST 2V 2020-03-18 (acc=RAD-20-031222)  OK",
    "2021-10-12 14:34:02  PACS   PREFETCH priors: OUTSIDE CT CHEST 2019 (CD import)  NOT FOUND",
    "2021-10-12 16:41:17  PACS   OPEN     acc=RAD-21-088431  user=rad_reader_07  wks=RDG-WS-12",
    "2021-10-12 16:44:03  RIS    REPORT   acc=RAD-21-088431  status=FINAL  user=rad_reader_07",
  ].join("\n");
  writeFileSync(join(out, "audit-log.txt"), audit);

  const now = new Date().toISOString();
  const seriesHash = sha256(Buffer.concat(p.files.map((f) => Buffer.from(f.sha256, "hex"))));

  const inventory = {
    case: "SS-R-0147",
    title: "Replicated read package: CT chest, 2021-10-12",
    generatedAt: now,
    attestation: "Demonstration only. Public research CT plus fictional clinical context and logs. No source-system availability, panel delivery, or reader consent has been verified. Hash covers ordered DICOM file hashes, not the complete packet.",
    packageHash: seriesHash,
    items: [
      { id: "dicom-series", label: `CT chest series (${p.geometry.instanceCount} instances, ${p.geometry.sliceThicknessMm} mm axial)`, source: "TCIA NBIA API; relabeled local files", standard: "DICOM", retrievedAt: now, sha256: seriesHash, status: "verified" },
      { id: "order", label: "Fictional imaging order ORM^O01", source: "Generated demo context", standard: "HL7 v2.5.1", retrievedAt: now, sha256: sha256(Buffer.from(hl7)), status: "verified" },
      { id: "prior-cxr", label: "Fictional prior report: XR CHEST 2V (2020-03-18)", source: "Generated FHIR R4 DiagnosticReport", standard: "FHIR R4", retrievedAt: now, sha256: sha256(Buffer.from(JSON.stringify(fhir.entry.find((e) => e.resource.id === "prior-cxr-2020")))), status: "verified" },
      { id: "chart", label: "Fictional chart (problems, meds, labs, allergy)", source: "Generated FHIR R4", standard: "FHIR R4", retrievedAt: now, sha256: sha256(Buffer.from(JSON.stringify(fhir))), status: "verified" },
      { id: "audit", label: "Fictional receipt and access log", source: "Generated example, not a system export", standard: "ATNA/syslog export", retrievedAt: now, sha256: sha256(Buffer.from(audit)), status: "verified" },
      ...(p.extraInventoryItems ?? []),
      { id: "gsps", label: "Original presentation state / hanging protocol", source: "Not available in demo", standard: "DICOM GSPS", retrievedAt: null, sha256: null, status: "partial", note: "Original display settings are unknown. Demo uses conventional lung/mediastinal window presets." },
      { id: "outside-prior", label: "Prior imaging pixels", source: "Not bundled", standard: "n/a", retrievedAt: null, sha256: null, status: "missing", note: "Only a fictional prior chest radiograph report is included. No prior image pixels are available." },
    ],
  };
  writeFileSync(join(out, "inventory.json"), JSON.stringify(inventory, null, 2));

  const manifest = {
    generatedAt: now,
    dataSource: p.dataSource,
    patient: { display: PATIENT.display, id: PATIENT.id, birthDate: PATIENT.birthDateIso, sex: PATIENT.sex, age: 62, pseudonym: true },
    study: {
      StudyInstanceUID: p.StudyInstanceUID,
      SeriesInstanceUID: p.SeriesInstanceUID,
      StudyDate: STUDY.date, StudyTime: STUDY.time, dateIso: STUDY.dateIso,
      AccessionNumber: STUDY.accession, StudyDescription: desc,
      SeriesDescription: p.seriesDescription ?? STUDY.seriesDescription, Modality: "CT",
      instanceCount: p.geometry.instanceCount, rows: p.geometry.rows, cols: p.geometry.cols,
      sliceThicknessMm: p.geometry.sliceThicknessMm, pixelSpacingMm: p.geometry.pixelSpacingMm,
      kvp: p.geometry.kvp, convolutionKernel: p.geometry.convolutionKernel,
      referring: "Nguyen, Peter MD", institution: STUDY.institution,
    },
    defaultVoi: { ww: 1500, wl: -600 },
    presets: [
      { name: "Lung", ww: 1500, wl: -600 },
      { name: "Mediastinum", ww: 350, wl: 40 },
      { name: "Bone", ww: 2000, wl: 400 },
    ],
    nodule: p.nodule,
    readingContext: {
      reason: "Persistent cough x6 weeks; 30 pack-year former smoker. Evaluate.",
      note:
        "PULMONOLOGY CLINIC NOTE 2021-10-05\n" +
        "62M, former smoker (30 pack-years, quit 2015), presents with persistent dry cough x6 weeks. " +
        "No fever, hemoptysis, or weight loss. Mild COPD on albuterol PRN. Exam: scattered end-expiratory " +
        "wheeze, otherwise clear. " +
        (p.contrast === false
          ? "Plan: CT chest without contrast; return visit after imaging.\n- P. Nguyen, MD"
          : "Renal function adequate for contrast (Cr 0.98). Plan: CT chest with contrast; return visit after imaging.\n- P. Nguyen, MD"),
    },
    files: p.files,
    worklist: [
      { patient: "MORALES, RITA", mrn: "MRN-102938", accession: "RAD-21-088422", exam: "CT ABDOMEN PELVIS W", datetime: "2021-10-12 13:58", priors: 2, status: "Unread" },
      { patient: "KOWALSKI, STAN", mrn: "MRN-558201", accession: "RAD-21-088427", exam: "XR CHEST 2V", datetime: "2021-10-12 14:10", priors: 1, status: "Unread" },
      { patient: PATIENT.display, mrn: PATIENT.id, accession: STUDY.accession, exam: desc, datetime: "2021-10-12 14:32", priors: 1, status: "Unread", index: true },
      { patient: "THIBODEAUX, ANNE", mrn: "MRN-773320", accession: "RAD-21-088435", exam: "MR BRAIN WO+W", datetime: "2021-10-12 14:41", priors: 0, status: "Unread" },
      { patient: "OYELARAN, FEMI", mrn: "MRN-469115", accession: "RAD-21-088438", exam: "CT HEAD WO", datetime: "2021-10-12 14:49", priors: 3, status: "Unread" },
      { patient: "BRENNAN, MARGARET", mrn: "MRN-220574", accession: "RAD-21-088441", exam: "US ABDOMEN COMPLETE", datetime: "2021-10-12 15:02", priors: 0, status: "Unread" },
    ],
  };
  writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
  return { manifest, inventory };
}

function buildFhir(p, desc, cpt) {
  const PT_ID = "blinded-case-r0147";
  return {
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
          code: { coding: [{ system: "http://www.ama-assn.org/go/cpt", code: cpt, display: desc }], text: desc },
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
            { system: "urn:dicom:uid", value: `urn:oid:${p.StudyInstanceUID}` },
            { system: "urn:ehr:accession", value: STUDY.accession },
          ],
          modality: [{ system: "http://dicom.nema.org/resources/ontology/DCM", code: "CT" }],
          description: desc,
          numberOfSeries: 1, numberOfInstances: p.geometry.instanceCount,
          series: [{
            uid: p.SeriesInstanceUID, number: 2,
            modality: { system: "http://dicom.nema.org/resources/ontology/DCM", code: "CT" },
            description: p.seriesDescription ?? STUDY.seriesDescription, numberOfInstances: p.geometry.instanceCount,
            bodySite: { display: "Chest" },
          }],
        },
      },
    ],
  };
}
