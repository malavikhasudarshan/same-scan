export type EhrSkin = "epic" | "cerner" | "meditech";
export type PacsSkin = "sectra" | "vue" | "visage";
export type SourceMode = "siim" | "local";

export interface WorklistRow {
  patient: string;
  mrn: string;
  accession: string;
  exam: string;
  datetime: string;
  priors: number;
  status: string;
  index?: boolean;
}

export interface Manifest {
  generatedAt: string;
  dataSource?: string;
  patient: { display: string; id: string; birthDate: string; sex: string; age: number; pseudonym: boolean };
  study: {
    StudyInstanceUID: string;
    SeriesInstanceUID: string;
    StudyDate: string;
    StudyTime: string;
    dateIso: string;
    AccessionNumber: string;
    StudyDescription: string;
    SeriesDescription: string;
    Modality: string;
    instanceCount: number;
    rows: number;
    cols: number;
    sliceThicknessMm: number;
    pixelSpacingMm: number;
    kvp: number;
    convolutionKernel: string;
    referring: string;
    institution: string;
  };
  defaultVoi: { ww: number; wl: number };
  presets: { name: string; ww: number; wl: number }[];
  nodule: {
    col: number;
    row: number;
    centerSlice: number;
    sliceStart: number;
    sliceEnd: number;
    radiusPx: number;
    eqDiamMm?: number;
    side?: string;
    region?: string;
    description: string;
  };
  readingContext: { reason: string; note: string };
  files: { name: string; sopInstanceUID: string; instanceNumber: number; sha256: string; bytes: number }[];
  worklist: WorklistRow[];
}

export interface InventoryItem {
  id: string;
  label: string;
  source: string;
  standard: string;
  retrievedAt: string | null;
  sha256: string | null;
  status: "verified" | "partial" | "missing";
  note?: string;
}

export interface Inventory {
  case: string;
  title: string;
  generatedAt: string;
  attestation: string;
  packageHash: string;
  items: InventoryItem[];
}

export interface LabRow { name: string; value: string; unit: string; range: string; }

export interface Chart {
  patient: { name: string; mrn: string; dob: string; sex: string; age: number };
  allergies: string[];
  conditions: { text: string; code: string; onset: string }[];
  meds: string[];
  labs: LabRow[];
  order: { text: string; cpt: string; reason: string; requester: string; authoredOn: string; accession: string } | null;
  prior: { title: string; date: string; performer: string; conclusion: string } | null;
  imagingStudy: { description: string; started: string; instances: number; uid: string } | null;
}

export interface CaseData {
  manifest: Manifest;
  inventory: Inventory;
  fhir: unknown;
  chart: Chart;
  mode: SourceMode;
  imageIds: string[];
  worklist: WorklistRow[];
}
