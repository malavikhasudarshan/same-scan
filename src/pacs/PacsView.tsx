import { useState } from "react";
import type { CaseData, PacsSkin } from "../types";
import { Worklist } from "../components/Worklist";
import { CTViewer, type ViewerTool } from "../components/CTViewer";
import { ReportPanel } from "../components/ReportPanel";

interface Props {
  skin: PacsSkin;
  data: CaseData;
  reveal: boolean;
  studyOpen: boolean;
  setStudyOpen: (b: boolean) => void;
  notify: (msg: string) => void;
}

interface ToolDef {
  label: string;
  kind: ViewerTool | "reset" | "report" | "layout" | "snapshot" | "priors" | "unsupported";
}

const SKIN_META: Record<PacsSkin, { title: string; tools: ToolDef[] }> = {
  sectra: {
    title: "IDS-7-style diagnostic workstation (demo)",
    tools: [
      { label: "Layout", kind: "layout" },
      { label: "Stack", kind: "scroll" },
      { label: "Zoom", kind: "zoom" },
      { label: "Pan", kind: "pan" },
      { label: "W/L", kind: "wl" },
      { label: "Reset", kind: "reset" },
      { label: "Measure", kind: "measure" },
      { label: "Annotate", kind: "annotate" },
      { label: "Priors", kind: "priors" },
      { label: "Key image", kind: "snapshot" },
      { label: "Report", kind: "report" },
    ],
  },
  vue: {
    title: "Vue-style diagnostic viewer (demo)",
    tools: [
      { label: "Layout", kind: "layout" },
      { label: "Scroll", kind: "scroll" },
      { label: "Zoom", kind: "zoom" },
      { label: "Pan", kind: "pan" },
      { label: "Window", kind: "wl" },
      { label: "Reset", kind: "reset" },
      { label: "Measure", kind: "measure" },
      { label: "Annotate", kind: "annotate" },
      { label: "Priors", kind: "priors" },
      { label: "Key image", kind: "snapshot" },
      { label: "Report", kind: "report" },
    ],
  },
  visage: {
    title: "Visage-7-style viewer (demo)",
    tools: [
      { label: "Layout", kind: "layout" },
      { label: "MPR", kind: "unsupported" },
      { label: "Scroll", kind: "scroll" },
      { label: "Zoom", kind: "zoom" },
      { label: "Pan", kind: "pan" },
      { label: "W/L", kind: "wl" },
      { label: "Reset", kind: "reset" },
      { label: "Length", kind: "measure" },
      { label: "Annotate", kind: "annotate" },
      { label: "Priors", kind: "priors" },
      { label: "Key image", kind: "snapshot" },
      { label: "Dictate", kind: "report" },
    ],
  },
};

export function PacsView({ skin, data, reveal, studyOpen, setStudyOpen, notify }: Props) {
  const meta = SKIN_META[skin];
  const s = data.manifest.study;
  const [tool, setTool] = useState<ViewerTool>("wl");
  const [resetKey, setResetKey] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [priorsOpen, setPriorsOpen] = useState(false);
  const [split, setSplit] = useState(false);
  const [snapshotKey, setSnapshotKey] = useState(0);

  const onTool = (t: ToolDef) => {
    if (!studyOpen) {
      notify("Open the study first");
      return;
    }
    if (t.kind === "layout") setSplit(v => !v);
    else if (t.kind === "snapshot") setSnapshotKey(k => k + 1);
    else if (t.kind === "priors") setPriorsOpen(true);
    else if (t.kind === "unsupported") return;
    else if (t.kind === "reset") setResetKey((k) => k + 1);
    else if (t.kind === "report") setReportOpen(true);
    else setTool(t.kind);
  };

  return (
    <div className={`pacs skin-${skin}`}>
      <div className="pacs-titlebar">
        <span className="pacs-logo" />
        <span className="pacs-title">{meta.title}</span>
        <span className="pacs-user">rad_reviewer_03 · Reading station</span>
      </div>

      <div className="pacs-toolbar">
        {meta.tools.map((t) => (
          <button
            key={t.label}
            className={`tool ${studyOpen && tool === t.kind ? "on" : ""}`}
            onClick={() => onTool(t)}
            disabled={!studyOpen || t.kind === "unsupported"}
            title={t.kind === "unsupported" ? "MPR is not implemented in this axial-stack demo" : t.kind === "layout" ? "Toggle independent lung / mediastinal windows" : t.kind === "snapshot" ? "Download current image as PNG (pixels only, without overlays)" : t.label}
          >
            {t.label}
          </button>
        ))}
        <span className="toolbar-spacer" />
        {studyOpen && (
          <button className="tool back" onClick={() => setStudyOpen(false)}>⟵ Worklist</button>
        )}
      </div>

      {!studyOpen ? (
        <Worklist rows={data.worklist} reveal={reveal} onOpen={() => setStudyOpen(true)} />
      ) : (
        <div className="pacs-body">
          <aside className="series-rail">
            <div className="series-chip active">
              <div className="chip-modality">CT</div>
              <div className="chip-info">
                <div>{s.SeriesDescription}</div>
                <div>{s.instanceCount} img · {s.sliceThicknessMm} mm</div>
              </div>
            </div>
            <div
              className="series-chip disabled"
              role="button"
              tabIndex={0}
              onClick={() => setPriorsOpen(true)}
              onKeyDown={e => { if (e.key === "Enter") setPriorsOpen(true); }}
            >
              <div className="chip-modality">XR</div>
              <div className="chip-info">
                <div>PRIOR: CHEST 2V (2020)</div>
                <div>report in EHR</div>
              </div>
            </div>
          </aside>
          <section className="viewport-area">
            <CTViewer
              imageIds={data.imageIds}
              manifest={data.manifest}
              reveal={reveal}
              tool={tool}
              resetKey={resetKey}
              snapshotKey={snapshotKey}
            />
            {split && <CTViewer imageIds={data.imageIds} manifest={data.manifest} reveal={false} tool={tool} resetKey={resetKey} initialPreset="Mediastinum" />}
          </section>
        </div>
      )}

      <div className="pacs-statusbar">
        <span>{studyOpen ? `${data.manifest.patient.display} · Acc ${s.AccessionNumber}` : "Worklist: Unread"}</span>
        <span>
          {data.mode === "siim" ? "Archive: SIIM DICOMweb (QIDO/WADO-RS)" : "Archive: local replication package"}
        </span>
      </div>

      {reportOpen && <ReportPanel manifest={data.manifest} onClose={() => setReportOpen(false)} notify={notify} />}
      {priorsOpen && <div className="report-scrim" onClick={() => setPriorsOpen(false)}>
        <section className="report-panel prior-panel" onClick={e => e.stopPropagation()}>
          <header><h3>Prior report · {data.chart.prior?.title}</h3><button onClick={() => setPriorsOpen(false)}>Close</button></header>
          <p>{data.chart.prior?.date} · Fictional report for demonstration</p>
          <pre>{data.chart.prior?.conclusion}</pre>
          <p>Prior image pixels are not bundled. This viewer must not imply a full prior-image comparison.</p>
        </section>
      </div>}
    </div>
  );
}
