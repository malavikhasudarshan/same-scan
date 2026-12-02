import { useEffect, useRef, useState } from "react";
import { RenderingEngine, Enums, type Types } from "@cornerstonejs/core";
import { initCornerstone } from "../cornerstone";
import type { Manifest } from "../types";

interface Props {
  imageIds: string[];
  manifest: Manifest;
  reveal: boolean;
  /** active left-drag tool */
  tool?: ViewerTool;
  /** bump to reset zoom/pan */
  resetKey?: number;
  snapshotKey?: number;
  initialPreset?: "Lung" | "Mediastinum";
}

export type ViewerTool = "wl" | "zoom" | "pan" | "scroll" | "measure" | "annotate";
type WorldPoint = [number, number, number];
interface Mark { start: WorldPoint; end: WorldPoint; slice: number; kind: "measure" | "annotate"; }

let engineSeq = 0;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function CTViewer({ imageIds, manifest, reveal, tool = "wl", resetKey = 0, snapshotKey = 0, initialPreset = "Lung" }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const vpRef = useRef<Types.IStackViewport | null>(null);
  const engineRef = useRef<RenderingEngine | null>(null);

  const startIdx = Math.min(Math.floor(imageIds.length / 2), imageIds.length - 1);
  const [idx, setIdx] = useState(startIdx);
  const idxRef = useRef(startIdx);
  const [voi, setVoi] = useState(manifest.presets.find(p => p.name === initialPreset) ?? manifest.defaultVoi);
  const voiRef = useRef(voi);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [marks, setMarks] = useState<Mark[]>([]);
  const [, setRenderVersion] = useState(0);
  const marking = useRef<Mark | null>(null);
  const [ring, setRing] = useState<{ x: number; y: number; r: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const revealRef = useRef(reveal);
  revealRef.current = reveal;
  const toolRef = useRef<ViewerTool>(tool);
  toolRef.current = tool;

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
    } catch (e) {
      setError(`Could not position finding overlay: ${String(e)}`);
    }
  };

  /* mount / imageIds change */
  useEffect(() => {
    let cancelled = false;
    const el = elRef.current;
    if (!el) return;
    const onRender = () => {
      setLoaded(true);
      setRenderVersion(v => v + 1);
      updateRing();
    };
    el.addEventListener(Enums.Events.IMAGE_RENDERED, onRender);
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
      await vp.setStack(imageIds, idxRef.current);
      applyVoi(voiRef.current.ww, voiRef.current.wl);
    })().catch(e => { if (!cancelled) setError(`Unable to load CT: ${String(e)}`); });

    const ro = new ResizeObserver(() => engineRef.current?.resize(true));
    ro.observe(el);
    return () => {
      cancelled = true;
      el.removeEventListener(Enums.Events.IMAGE_RENDERED, onRender);
      ro.disconnect();
      engineRef.current?.destroy();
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
    vpRef.current?.setImageIdIndex(n).catch(e => setError(`Unable to load slice: ${String(e)}`));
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

  /* left-drag: behavior depends on the active tool */
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragRef.current = { x: e.clientX, y: e.clientY };
    (e.target as Element).setPointerCapture(e.pointerId);
    const kind = toolRef.current;
    if ((kind === "measure" || kind === "annotate") && vpRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const world = vpRef.current.canvasToWorld([e.clientX - rect.left, e.clientY - rect.top]);
      marking.current = { start: world, end: world, slice: idxRef.current, kind };
    }
  };
  const scrollRemainder = useRef(0);
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current = { x: e.clientX, y: e.clientY };
    const vp = vpRef.current;
    if (!vp) return;
    switch (toolRef.current) {
      case "measure":
      case "annotate": {
        const rect = e.currentTarget.getBoundingClientRect();
        if (marking.current) {
          marking.current.end = vp.canvasToWorld([e.clientX - rect.left, e.clientY - rect.top]);
          setRenderVersion(v => v + 1);
        }
        break;
      }
      case "wl": {
        const next = {
          ww: clamp(voiRef.current.ww + dx * 8, 10, 4000),
          wl: clamp(voiRef.current.wl + dy * 4, -1200, 2000),
        };
        voiRef.current = next;
        setVoi(next);
        applyVoi(next.ww, next.wl);
        break;
      }
      case "zoom": {
        const z = clamp(vp.getZoom() * (1 - dy * 0.005), 0.4, 12);
        vp.setZoom(z);
        vp.render();
        break;
      }
      case "pan": {
        const [px, py] = vp.getPan();
        vp.setPan([px + dx, py + dy]);
        vp.render();
        break;
      }
      case "scroll": {
        scrollRemainder.current += dy;
        const steps = Math.trunc(scrollRemainder.current / 8);
        if (steps !== 0) {
          scrollRemainder.current -= steps * 8;
          go(steps);
        }
        break;
      }
    }
  };
  const onPointerUp = () => {
    dragRef.current = null;
    if (marking.current) {
      const completed = marking.current;
      setMarks(existing => [...existing, completed]);
      marking.current = null;
    }
  };

  /* external reset request (toolbar Reset button) */
  const didMountReset = useRef(false);
  useEffect(() => {
    if (!didMountReset.current) {
      didMountReset.current = true;
      return;
    }
    const vp = vpRef.current;
    if (!vp) return;
    vp.resetCamera({ resetPan: true, resetZoom: true });
    setMarks([]);
    const d = manifest.defaultVoi;
    voiRef.current = d;
    setVoi(d);
    applyVoi(d.ww, d.wl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  useEffect(() => {
    if (!snapshotKey) return;
    const canvas = elRef.current?.querySelector("canvas");
    if (!canvas || !loaded) {
      setError("The CT image is not ready to export. Wait for it to load, then retry.");
      return;
    }
    try {
      const a = document.createElement("a");
      a.download = `same-scan-image-${idxRef.current + 1}.png`;
      a.href = canvas.toDataURL("image/png");
      document.body.append(a);
      a.click();
      a.remove();
    } catch (e) { setError(`Could not export image: ${String(e)}`); }
  }, [snapshotKey]);

  const setPreset = (ww: number, wl: number) => {
    const next = { ww, wl };
    voiRef.current = next;
    setVoi(next);
    applyVoi(ww, wl);
  };

  const s = manifest.study;
  const p = manifest.patient;
  const visibleMarks = [...marks, ...(marking.current ? [marking.current] : [])].filter(m => m.slice === idx);

  return (
    <div className="ct-wrap">
      <div
        className="ct-el"
        ref={elRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { dragRef.current = null; marking.current = null; }}
        onContextMenu={(e) => e.preventDefault()}
      />
      {error ? <div role="alert" className="ct-loading">{error}</div> : !loaded && <div className="ct-loading">Loading DICOM images...</div>}
      <svg className="measurement-layer">
        {visibleMarks.map((mark, i) => {
          const vp = vpRef.current;
          if (!vp) return null;
          const a = vp.worldToCanvas(mark.start), b = vp.worldToCanvas(mark.end);
          const mm = Math.hypot(...mark.start.map((v, j) => v - mark.end[j]));
          return <g key={i}>
            {mark.kind === "measure" ? <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} /> : <circle cx={a[0]} cy={a[1]} r="10" />}
            <text x={b[0] + 8} y={b[1] - 8}>{mark.kind === "measure" ? `${mm.toFixed(1)} mm` : "Reader mark"}</text>
          </g>;
        })}
      </svg>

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
        <div className="hint">
          {tool === "wl" ? "wheel: scroll · drag: window/level" :
           tool === "zoom" ? "wheel: scroll · drag: zoom" :
           tool === "pan" ? "wheel: scroll · drag: pan" :
           tool === "measure" ? "drag: measure length · Reset clears marks" :
           tool === "annotate" ? "click: add reader mark · Reset clears marks" :
           "wheel or drag: scroll stack"}
        </div>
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
          vpRef.current?.setImageIdIndex(n).catch(e => setError(`Unable to load slice: ${String(e)}`));
        }}
        aria-label="CT slice"
      />
      {reveal && <button className="finding-jump" onClick={() => go(manifest.nodule.centerSlice - idxRef.current)}>Show annotated slice</button>}

      {/* ground-truth reveal (counsel view only) */}
      {ring && (
        <>
          <div className="gt-ring" style={{ left: ring.x - ring.r, top: ring.y - ring.r, width: ring.r * 2, height: ring.r * 2 }} />
          <div className="gt-label" title={manifest.nodule.description} style={{ left: ring.x + ring.r + 8, top: ring.y - 10 }}>
            Expert annotation · ~{manifest.nodule.eqDiamMm} mm
          </div>
        </>
      )}
    </div>
  );
}
