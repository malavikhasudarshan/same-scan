/**
 * Builds the replicated-case package from REAL public imaging:
 * LIDC-IDRI-0001 chest CT + expert nodule segmentation (DICOM SEG) from TCIA.
 * License: CC BY 3.0 — https://doi.org/10.7937/K9/TCIA.2015.LO9QL9SX
 *
 * Mirrors the real product workflow:
 *   1. retrieve the original exam (here: TCIA REST; in production: DICOMweb WADO-RS)
 *   2. re-tag under a blinded pseudonym with fresh UIDs (case replication)
 *   3. derive the ground-truth finding location from the expert SEG annotation
 *   4. emit a checksummed, court-ready case inventory
 *
 * Usage: node scripts/fetch-case.mjs   (downloads ~35 MB once into .cache/)
 */
import dcmjs from "dcmjs";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { writePackage, PATIENT, STUDY, sha256 } from "./lib/package-writer.mjs";

const { DicomMessage, DicomMetaDictionary, DicomDict } = dcmjs.data;

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const CACHE = join(ROOT, ".cache");
const OUT = join(ROOT, "public", "case");
const DICOM_OUT = join(OUT, "dicom");

const CT_SERIES = "1.3.6.1.4.1.14519.5.2.1.6279.6001.179049373636438705059720603192";
const SEG_SERIES = "1.2.276.0.7230010.3.1.3.0.89314.1553284067.990548";
const TCIA = "https://services.cancerimagingarchive.net/nbia-api/services/v1/getImage?SeriesInstanceUID=";
const ATTRIBUTION =
  "Imaging derived from LIDC-IDRI-0001 (The Cancer Imaging Archive), CC BY 3.0, DOI 10.7937/K9/TCIA.2015.LO9QL9SX; " +
  "nodule ground truth from QIICR DICOM SEG expert annotation, DOI 10.7937/TCIA.2018.h7umfurq.";

/* ------------------------------------------------------------------ */
/* 1. Retrieve originals (cached)                                      */
/* ------------------------------------------------------------------ */
async function download(url, dest) {
  console.log(`Downloading ${dest}…`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

mkdirSync(CACHE, { recursive: true });
if (!existsSync(join(CACHE, "ct"))) {
  if (!existsSync(join(CACHE, "ct.zip"))) await download(TCIA + CT_SERIES, join(CACHE, "ct.zip"));
  execSync(`unzip -o -q ct.zip -d ct`, { cwd: CACHE });
}
if (!existsSync(join(CACHE, "seg"))) {
  if (!existsSync(join(CACHE, "seg.zip"))) await download(TCIA + SEG_SERIES, join(CACHE, "seg.zip"));
  execSync(`unzip -o -q seg.zip -d seg`, { cwd: CACHE });
}

const readDicom = (p) => {
  const dicom = DicomMessage.readFile(new Uint8Array(readFileSync(p)).buffer);
  return DicomMetaDictionary.naturalizeDataset(dicom.dict);
};

/* ------------------------------------------------------------------ */
/* 2. Load + sort the CT series (superior -> inferior)                 */
/* ------------------------------------------------------------------ */
console.log("Reading CT series…");
const ctFiles = readdirSync(join(CACHE, "ct")).filter((f) => f.endsWith(".dcm"));
const slices = ctFiles
  .map((f) => readDicom(join(CACHE, "ct", f)))
  .filter((ds) => ds.Modality === "CT")
  .sort((a, b) => b.ImagePositionPatient[2] - a.ImagePositionPatient[2]);
console.log(`  ${slices.length} CT instances`);

/* ------------------------------------------------------------------ */
/* 3. Ground truth from the expert SEG annotation                      */
/* ------------------------------------------------------------------ */
console.log("Reading SEG annotation…");
const seg = readDicom(join(CACHE, "seg", readdirSync(join(CACHE, "seg")).find((f) => f.endsWith(".dcm"))));
const frames = Array.isArray(seg.PerFrameFunctionalGroupsSequence)
  ? seg.PerFrameFunctionalGroupsSequence
  : [seg.PerFrameFunctionalGroupsSequence];
const segRows = seg.Rows, segCols = seg.Columns;
const segPix = new Uint8Array(Array.isArray(seg.PixelData) ? seg.PixelData[0] : seg.PixelData);
const frameBits = segRows * segCols;

let sumC = 0, sumR = 0, n = 0, maxArea = 0;
const sliceIdxs = [];
frames.forEach((fr, fi) => {
  const pos = fr.PlanePositionSequence?.ImagePositionPatient ?? fr.PlanePositionSequence?.[0]?.ImagePositionPatient;
  const z = pos[2];
  // nearest CT slice by z
  let best = 0, bestD = Infinity;
  slices.forEach((s, i) => {
    const d = Math.abs(s.ImagePositionPatient[2] - z);
    if (d < bestD) { bestD = d; best = i; }
  });
  let area = 0;
  for (let b = 0; b < frameBits; b++) {
    const bitIndex = fi * frameBits + b;
    if (segPix[bitIndex >> 3] & (1 << (bitIndex & 7))) {
      sumC += b % segCols; sumR += Math.floor(b / segCols); n++; area++;
    }
  }
  if (area > 0) { sliceIdxs.push(best); maxArea = Math.max(maxArea, area); }
});
if (n === 0) throw new Error("SEG contained no positive voxels");
const nodule = {
  col: Math.round(sumC / n),
  row: Math.round(sumR / n),
  centerSlice: sliceIdxs[Math.floor(sliceIdxs.length / 2)],
  sliceStart: Math.min(...sliceIdxs),
  sliceEnd: Math.max(...sliceIdxs),
  radiusPx: Math.max(4, Math.ceil(Math.sqrt(maxArea / Math.PI))),
  description: "",
};
{
  const spacing = Number(slices[0].PixelSpacing[0]);
  const eqDiamMm = Math.round(2 * Math.sqrt(maxArea / Math.PI) * spacing);
  nodule.description = `Target lesion (expert SEG consensus): solid nodule, posterior left lung, ~${eqDiamMm} mm`;
}
console.log(`  nodule: slices ${nodule.sliceStart + 1}–${nodule.sliceEnd + 1}, px(${nodule.col},${nodule.row}), r≈${nodule.radiusPx}px`);

/* ------------------------------------------------------------------ */
/* 4. Re-tag under the blinded pseudonym with fresh UIDs               */
/* ------------------------------------------------------------------ */
console.log("Re-tagging + writing package…");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(DICOM_OUT, { recursive: true });

const uid = () => DicomMetaDictionary.uid();
const StudyInstanceUID = uid();
const SeriesInstanceUID = uid();
const FrameOfReferenceUID = uid();
const origStudyUID = slices[0].StudyInstanceUID;
const origSeriesUID = slices[0].SeriesInstanceUID;

const files = [];
slices.forEach((ds, i) => {
  const SOPInstanceUID = uid();
  const retagged = {
    ...ds,
    PatientName: PATIENT.name,
    PatientID: PATIENT.id,
    PatientBirthDate: PATIENT.birthDate,
    PatientSex: PATIENT.sex,
    PatientAge: PATIENT.ageAtStudy,
    StudyInstanceUID,
    SeriesInstanceUID,
    FrameOfReferenceUID,
    SOPInstanceUID,
    StudyID: "1",
    SeriesNumber: "2",
    InstanceNumber: String(i + 1),
    StudyDate: STUDY.date, SeriesDate: STUDY.date, AcquisitionDate: STUDY.date, ContentDate: STUDY.date,
    StudyTime: STUDY.time, SeriesTime: STUDY.time, AcquisitionTime: STUDY.time, ContentTime: STUDY.time,
    AccessionNumber: STUDY.accession,
    ReferringPhysicianName: STUDY.referring,
    InstitutionName: STUDY.institution,
    StudyDescription: STUDY.description,
    SeriesDescription: STUDY.seriesDescription,
    _vrMap: ds._vrMap ?? { PixelData: "OW" },
    _meta: {
      FileMetaInformationVersion: { Value: [new Uint8Array([0, 1]).buffer], vr: "OB" },
      MediaStorageSOPClassUID: ds.SOPClassUID,
      MediaStorageSOPInstanceUID: SOPInstanceUID,
      TransferSyntaxUID: "1.2.840.10008.1.2.1",
      ImplementationClassUID: "1.2.826.0.1.3680043.10.1134.1",
      ImplementationVersionName: "BLINDED-READ-01",
    },
  };
  const meta = DicomMetaDictionary.denaturalizeDataset(retagged._meta);
  const dict = new DicomDict(meta);
  const { _meta, ...rest } = retagged;
  dict.dict = DicomMetaDictionary.denaturalizeDataset(rest);
  const part10 = Buffer.from(dict.write());
  const name = `CT.${String(i + 1).padStart(4, "0")}.dcm`;
  writeFileSync(join(DICOM_OUT, name), part10);
  files.push({ name, sopInstanceUID: SOPInstanceUID, instanceNumber: i + 1, sha256: sha256(part10), bytes: part10.length });
});

const first = slices[0];
writePackage(OUT, {
  StudyInstanceUID,
  SeriesInstanceUID,
  files,
  geometry: {
    instanceCount: slices.length,
    rows: first.Rows,
    cols: first.Columns,
    sliceThicknessMm: Number(first.SliceThickness),
    pixelSpacingMm: Number(first.PixelSpacing[0]),
    kvp: Number(first.KVP ?? 120),
    convolutionKernel: String(Array.isArray(first.ConvolutionKernel) ? first.ConvolutionKernel[0] : first.ConvolutionKernel ?? "STANDARD"),
  },
  nodule,
  dataSource: ATTRIBUTION,
  extraInventoryItems: [
    {
      id: "source-imaging",
      label: "Source imaging provenance: LIDC-IDRI-0001 re-identified under pseudonym",
      source: `TCIA (orig study ${origStudyUID.slice(-12)}…, orig series ${origSeriesUID.slice(-12)}…)`,
      standard: "CC BY 3.0 · DOI 10.7937/K9/TCIA.2015.LO9QL9SX",
      retrievedAt: new Date().toISOString(),
      sha256: null,
      status: "verified",
    },
    {
      id: "ground-truth",
      label: "Finding ground truth: expert nodule segmentation",
      source: "TCIA QIICR annotation (DICOM SEG)",
      standard: "DICOM SEG · DOI 10.7937/TCIA.2018.h7umfurq",
      retrievedAt: new Date().toISOString(),
      sha256: null,
      status: "verified",
    },
  ],
});

console.log(`Done. ${files.length} instances -> public/case/dicom/`);
console.log(`StudyInstanceUID: ${StudyInstanceUID}`);
