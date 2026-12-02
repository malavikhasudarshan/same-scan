import type { CaseData, PacsSkin } from "../types";
import { Worklist } from "../components/Worklist";
import { CTViewer } from "../components/CTViewer";

interface Props {
  skin: PacsSkin;
  data: CaseData;
  reveal: boolean;
  studyOpen: boolean;
  setStudyOpen: (b: boolean) => void;
}

const SKIN_META: Record<PacsSkin, { title: string; tools: string[] }> = {
  sectra: {
    title: "IDS-7-style diagnostic workstation (demo)",
    tools: ["Layout", "Stack", "Zoom", "Pan", "W/L", "Measure", "Annotate", "Priors", "Report"],
  },
  vue: {
    title: "Vue-style diagnostic viewer (demo)",
    tools: ["Viewer", "Layout", "Scroll", "Window", "Measure", "Compare", "Key image", "Report"],
  },
  visage: {
    title: "Visage-7-style viewer (demo)",
    tools: ["2D", "MPR", "Scroll", "W/L", "ROI", "Snapshot", "Priors", "Dictate"],
  },
};

export function PacsView({ skin, data, reveal, studyOpen, setStudyOpen }: Props) {
  const meta = SKIN_META[skin];
  const s = data.manifest.study;

  return (
    <div className={`pacs skin-${skin}`}>
      <div className="pacs-titlebar">
        <span className="pacs-logo" />
        <span className="pacs-title">{meta.title}</span>
        <span className="pacs-user">rad_reviewer_03 · Reading station</span>
      </div>

      <div className="pacs-toolbar">
        {meta.tools.map((t) => (
          <button key={t} className="tool">{t}</button>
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
            <div className="series-chip disabled">
              <div className="chip-modality">XR</div>
              <div className="chip-info">
                <div>PRIOR: CHEST 2V (2020)</div>
                <div>report only — see EHR</div>
              </div>
            </div>
          </aside>
          <section className="viewport-area">
            <CTViewer imageIds={data.imageIds} manifest={data.manifest} reveal={reveal} />
          </section>
        </div>
      )}

      <div className="pacs-statusbar">
        <span>{studyOpen ? `${data.manifest.patient.display} · Acc ${s.AccessionNumber}` : "Worklist — Unread"}</span>
        <span>
          {data.mode === "siim" ? "Archive: SIIM DICOMweb (QIDO/WADO-RS)" : "Archive: local replication package"}
        </span>
      </div>
    </div>
  );
}
