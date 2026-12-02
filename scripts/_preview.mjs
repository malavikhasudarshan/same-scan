import dcmjs from 'dcmjs';
import { readFileSync, writeFileSync } from 'node:fs';
const { DicomMessage, DicomMetaDictionary } = dcmjs.data;
function toPGM(slice, out, ww, wl) {
  const buf = readFileSync(`public/case/dicom/CT.${String(slice).padStart(4,'0')}.dcm`);
  const dicom = DicomMessage.readFile(new Uint8Array(buf).buffer);
  const ds = DicomMetaDictionary.naturalizeDataset(dicom.dict);
  const px = new Uint16Array(ds.PixelData[0] ?? ds.PixelData);
  const lo = wl - ww/2;
  const img = Buffer.alloc(256*256);
  for (let i=0;i<px.length;i++) {
    const hu = px[i] - 1024;
    img[i] = Math.max(0, Math.min(255, Math.round(((hu-lo)/ww)*255)));
  }
  writeFileSync(out, Buffer.concat([Buffer.from(`P5\n256 256\n255\n`), img]));
}
toPGM(33, '/tmp/s33_lung.pgm', 1500, -600);
toPGM(60, '/tmp/s60_lung.pgm', 1500, -600);
toPGM(60, '/tmp/s60_med.pgm', 350, 40);
toPGM(90, '/tmp/s90_lung.pgm', 1500, -600);
console.log('ok');
