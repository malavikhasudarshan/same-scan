import dcmjs from 'dcmjs';
import { readFileSync } from 'node:fs';
const { DicomMessage, DicomMetaDictionary } = dcmjs.data;
const dicom = DicomMessage.readFile(new Uint8Array(readFileSync('.cache/ct/00000067.dcm')).buffer);
const ds = DicomMetaDictionary.naturalizeDataset(dicom.dict);
const pick = (...ks)=>Object.fromEntries(ks.map(k=>[k, ds[k]]));
console.log(JSON.stringify(pick('ContrastBolusAgent','ContrastBolusRoute','StudyDescription','SeriesDescription','ScanOptions','ReconstructionDiameter','PatientPosition','SliceThickness','DataCollectionDiameter','TableHeight','GantryDetectorTilt','ExposureTime','XRayTubeCurrent','Exposure'),null,1));
