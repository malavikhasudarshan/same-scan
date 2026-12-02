import { useEffect, useRef, useState } from "react";
import { RenderingEngine, Enums, type Types } from "@cornerstonejs/core";
import { initCornerstone } from "../cornerstone";
import type { Manifest } from "../types";

interface Props {
  imageIds: string[];
  manifest: Manifest;
  reveal: boolean;
  /** skin-specific overlay accent handled via CSS on the enclosing element */
  children?: never;
}

let engineSeq = 0;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function CTViewer({ imageIds, manifest, reveal }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const vpRef = useRef<Types.IStackViewport | null>(null);
  const engineRef = useRef<RenderingEngine | null>(null);

  const startIdx = Math.min(Math.floor(imageIds.length / 2), imageIds.length - 1);
  const [idx, setIdx] = useState(startIdx);
  const idxRef = useRef(startIdx);
  const [voi, setVoi] = useState(manifest.defaultVoi);
  const voiRef = useRef(voi);
  const [loaded, setLoaded] = useState(false);
  const [ring, setRing] = useState<{ x: number; y: number; r: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const revealRef = useRef(reveal);
  revealRef.current = reveal;

  const applyVoi = (ww: number, wl: number) => {
    const vp = vpRef.current;
    if (!vp) return;
    vp.setProperties({ voiRange: { lower: wl - ww / 2, upper: wl + ww / 2 } });
    vp.render();
  };

  const updateRing = () => {
    const vp = vpRef.current;
    const nod = manifest.nodule;
    const i = idxRef.current;
    if (!vp || !revealRef.current || i < nod.sliceStart || i > nod.sliceEnd) {
      setRing(null);
      return;
    }
    try {
      const ps = manifest.study.pixelSpacingMm;
      // world coords from voxel indices (axial series, identity orientation)
      const img = vp.getImageData();
      if (!img) return setRing(null);
      const origin = img.origin;
      const wx = origin[0] + nod.col * ps;
      const wy = origin[1] + nod.row * ps;
      const wz = origin[2];
      const c = vp.worldToCanvas([wx, wy, wz]);
      const e = vp.worldToCanvas([wx + nod.radiusPx * ps, wy, wz]);
      setRing({ x: c[0], y: c[1], r: Math.hypot(e[0] - c[0], e[1] - c[1]) + 10 });
    } catch {
      setRing(null);
    }
  };

  /* mount / imageIds change */
  useEffect(() => {
    let cancelled = false;
    const el = elRef.current;
    if (!el) return;
    (async () => {
      await initCornerstone();
      if (cancelled) return;
      const engine = new RenderingEngine(`re-${engineSeq++}`);
      engineRef.current = engine;
      engine.enableElement({
        viewportId: "ct",
        element: el,
        type: Enums.ViewportType.STACK,
        defaultOptions: { background: [0, 0, 0] },
      });
      const vp = engine.getViewport("ct") as Types.IStackViewport;
      vpRef.current = vp;
      el.addEventListener(Enums.Events.IMAGE_RENDERED, () => {
        setLoaded(true);
        updateRing();
      });
      await vp.setStack(imageIds, idxRef.current);
      applyVoi(voiRef.current.ww, voiRef.current.wl);
    })();

    const ro = new ResizeObserver(() => engineRef.current?.resize(true));
    ro.observe(el);
    return () => {
      cancelled = true;
      ro.disconnect();
      try { engineRef.current?.destroy(); } catch { /* already gone */ }
      engineRef.current = null;
      vpRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageIds]);

  useEffect(updateRing, [idx, reveal]); // eslint-disable-line react-hooks/exhaustive-deps

  /* stack scroll */
  const go = (d: number) => {
    const n = clamp(idxRef.current + d, 0, imageIds.length - 1);
    if (n === idxRef.current) return;
    idxRef.current = n;
    setIdx(n);
    vpRef.current?.setImageIdIndex(n);
  };

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      go(e.deltaY > 0 ? 1 : -1);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageIds.length]);

  /* left-drag window/level */
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragRef.current = { x: e.clientX, y: e.clientY };
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current = { x: e.clientX, y: e.clientY };
    const next = {
      ww: clamp(voiRef.current.ww + dx * 8, 10, 4000),
      wl: clamp(voiRef.current.wl + dy * 4, -1200, 2000),
    };
    voiRef.current = next;
    setVoi(next);
    applyVoi(next.ww, next.wl);
  };
  const onPointerUp = () => (dragRef.current = null);

  const setPreset = (ww: number, wl: number) => {
    const next = { ww, wl };
    voiRef.current = next;
    setVoi(next);
    applyVoi(ww, wl);
  };

  const s = manifest.study;
  const p = manifest.patient;

  return (
    <div className="ct-wrap">
      <div
        className="ct-el"
        ref={elRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onContextMenu={(e) => e.preventDefault()}
      />
      {!loaded && <div className="ct-loading">Retrieving images via {imageIds[0]?.startsWith("wadors") ? "DICOMweb WADO-RS" : "DICOM (local archive)"}…</div>}

      {/* corner overlays */}
      <div className="ovl tl">
        <div>{p.display}</div>
        <div>{p.id} · {p.sex} · {manifest.patient.age}Y</div>
        <div>{s.StudyDescription}</div>
        <div>Acc {s.AccessionNumber}</div>
      </div>
      <div className="ovl tr">
        <div>{s.institution}</div>
        <div>{s.dateIso} 14:32</div>
        <div>{s.SeriesDescription}</div>
      </div>
      <div className="ovl bl">
        <div>Im: {idx + 1}/{imageIds.length}</div>
        <div>Thk {s.sliceThicknessMm.toFixed(1)} mm · {s.kvp} kV · {s.convolutionKernel}</div>
      </div>
      <div className="ovl br">
        <div>W {Math.round(voi.ww)} / L {Math.round(voi.wl)}</div>
        <div className="presets">
          {manifest.presets.map((pr) => (
            <button key={pr.name} onClick={() => setPreset(pr.ww, pr.wl)}>{pr.name}</button>
          ))}
        </div>
        <div className="hint">wheel: scroll · drag: W/L</div>
      </div>

      {/* slice slider */}
      <input
        className="slice-slider"
        type="range"
        min={0}
        max={imageIds.length - 1}
        value={idx}
        onChange={(e) => {
          const n = Number(e.target.value);
          idxRef.current = n;
          setIdx(n);
          vpRef.current?.setImageIdIndex(n);
        }}
      />

      {/* ground-truth reveal (counsel view only) */}
      {ring && (
        <>
          <div className="gt-ring" style={{ left: ring.x - ring.r, top: ring.y - ring.r, width: ring.r * 2, height: ring.r * 2 }} />
          <div className="gt-label" style={{ left: ring.x + ring.r + 8, top: ring.y - 10 }}>
            {manifest.nodule.description}
          </div>
        </>
      )}
    </div>
  );
}
