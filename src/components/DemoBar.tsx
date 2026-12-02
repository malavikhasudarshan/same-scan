import type { EhrSkin, PacsSkin, SourceMode } from "../types";

interface Props {
  view: "pacs" | "ehr";
  setView: (v: "pacs" | "ehr") => void;
  ehrSkin: EhrSkin;
  setEhrSkin: (s: EhrSkin) => void;
  pacsSkin: PacsSkin;
  setPacsSkin: (s: PacsSkin) => void;
  reveal: boolean;
  setReveal: (b: boolean) => void;
  mode: SourceMode;
  onInventory: () => void;
}

export function DemoBar({ view, setView, ehrSkin, setEhrSkin, pacsSkin, setPacsSkin, reveal, setReveal, mode, onInventory }: Props) {
  return (
    <header className="demobar">
      <div className="brand">
        <span className="brand-mark">VALID</span>
        <span className="brand-sub">Blinded read replication for malpractice defense</span>
      </div>

      <div className="demobar-controls">
        <div className="seg">
          <button className={view === "ehr" ? "on" : ""} onClick={() => setView("ehr")}>EHR</button>
          <button className={view === "pacs" ? "on" : ""} onClick={() => setView("pacs")}>PACS</button>
        </div>

        {view === "ehr" ? (
          <select value={ehrSkin} onChange={(e) => setEhrSkin(e.target.value as EhrSkin)}>
            <option value="epic">Epic-style (Hyperspace)</option>
            <option value="cerner">Oracle Health-style (PowerChart)</option>
            <option value="meditech">MEDITECH Expanse-style</option>
          </select>
        ) : (
          <select value={pacsSkin} onChange={(e) => setPacsSkin(e.target.value as PacsSkin)}>
            <option value="sectra">Sectra IDS7-style</option>
            <option value="vue">Philips Vue-style</option>
            <option value="visage">Visage 7-style</option>
          </select>
        )}

        <label className={`reveal ${reveal ? "on" : ""}`} title="Toggle between what the reader sees and what counsel sees">
          <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} />
          Counsel view
        </label>

        <button className="inv-btn" onClick={onInventory}>Case inventory</button>

        <span className={`source ${mode}`}>
          {mode === "siim" ? "LIVE: SIIM DICOMweb + FHIR" : "LOCAL: bundled package"}
        </span>
      </div>
    </header>
  );
}
