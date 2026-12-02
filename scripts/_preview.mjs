import dcmjs from 'dcmjs';
import { readFileSync, writeFileSync } from 'node:fs';
const { DicomMessage, DicomMetaDictionary } = dcmjs.data;
function toPGM(slice, out, ww, wl, mark) {
  const buf = readFileSync(`public/case/dicom/CT.${String(slice).padStart(4,'0')}.dcm`);
  const dicom = DicomMessage.readFile(new Uint8Array(buf).buffer);
  const ds = DicomMetaDictionary.naturalizeDataset(dicom.dict);
  const raw = ds.PixelData[0] ?? ds.PixelData;
  const px = ds.PixelRepresentation === 1 ? new Int16Array(raw) : new Uint16Array(raw);
  const icpt = Number(ds.RescaleIntercept ?? 0), slope = Number(ds.RescaleSlope ?? 1);
  const N = ds.Columns;
  const lo = wl - ww/2;
  const img = Buffer.alloc(N*N);
  for (let i=0;i<px.length;i++) {
    const hu = px[i]*slope + icpt;
    img[i] = Math.max(0, Math.min(255, Math.round(((hu-lo)/ww)*255)));
  }
  if (mark) { // draw box corners around nodule
    const [c,r,rad] = mark;
    for (let d=-rad; d<=rad; d++) {
      for (const [x,y] of [[c+d,r-rad],[c+d,r+rad],[c-rad,r+d],[c+rad,r+d]]) {
        if (x>=0&&y>=0&&x<N&&y<N) img[y*N+x] = 255;
      }
    }
  }
  writeFileSync(out, Buffer.concat([Buffer.from(`P5\n${N} ${N}\n255\n`), img]));
}
const m = JSON.parse(readFileSync('public/case/manifest.json','utf8'));
const nod = m.nodule;
toPGM(nod.centerSlice+1, '/tmp/lidc_nodule.pgm', 1500, -600, [nod.col, nod.row, nod.radiusPx+8]);
toPGM(nod.centerSlice+1, '/tmp/lidc_clean.pgm', 1500, -600);
toPGM(70, '/tmp/lidc_mid.pgm', 1500, -600);
console.log('center slice', nod.centerSlice+1);
