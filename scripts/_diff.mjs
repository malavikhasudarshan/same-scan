import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const dicomParser = require('dicom-parser');
function probe(p) {
  const bytes = new Uint8Array(readFileSync(p));
  try {
    const ds = dicomParser.parseDicom(bytes);
    const pde = ds.elements.x7fe00010;
    return {
      ts: ds.string('x00020010'),
      rows: ds.uint16('x00280010'),
      bitsAlloc: ds.uint16('x00280100'),
      pixelRep: ds.uint16('x00280103'),
      pdVr: pde?.vr, pdLen: pde?.length, pdOffset: pde?.dataOffset,
      hadUndefLen: pde?.hadUndefinedLength ?? false,
      intercept: ds.string('x00281052'), slope: ds.string('x00281053'),
      photometric: ds.string('x00280004'),
      pixelSpacing: ds.string('x00280030'),
      wc: ds.string('x00281050'),
    };
  } catch (e) { return { err: String(e).slice(0,300) }; }
}
console.log('ORIG :', JSON.stringify(probe('.cache/ct/00000067.dcm')));
console.log('RETAG:', JSON.stringify(probe('public/case/dicom/CT.0067.dcm')));
