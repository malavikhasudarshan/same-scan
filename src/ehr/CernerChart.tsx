import { useState } from "react";
import type { CaseData } from "../types";
import { ChartSection } from "./ChartSection";

interface Props {
  data: CaseData;
  onOpenPacs: () => void;
  notify: (msg: string) => void;
}

/** Oracle Health (Cerner) PowerChart-inspired view (generic look-alike). */
export function CernerChart({ data, onOpenPacs }: Props) {
  const c = data.chart;
  const m = data.manifest;
  const [tab, setTab] = useState("Results Review");
  return (
    <div className="ehr skin-cerner">
      <div className="pc-titlebar">
        {c.patient.name} - Opened by rad_reviewer_03 - PowerChart-style (demo)
      </div>
      <div className="pc-menubar">
        {["Task", "Edit", "View", "Patient", "Chart", "Links", "Notifications", "Navigation", "Help"].map((mi) => (
          <span key={mi}>{mi}</span>
        ))}
      </div>
      <div className="pc-banner">
        <div className="pc-banner-name">{c.patient.name}</div>
        <div className="pc-banner-grid">
          <span>DOB: {c.patient.dob}</span>
          <span>Age: {c.patient.age} Years</span>
          <span>Sex: {c.patient.sex}</span>
          <span>MRN: {c.patient.mrn}</span>
          <span className="alert">Allergies: {c.allergies.join(", ")}</span>
          <span>Loc: Outpatient</span>
        </div>
      </div>

      <div className="pc-body">
        <nav className="pc-menu">
          <div className="pc-menu-title">Menu</div>
          {["Results Review", "Documentation", "Orders", "Medication List", "Problem List", "Allergies", "Histories", "MAR Summary", "Form Browser"].map((item) => (
            <button
              key={item}
              className={`pc-item ${item === tab ? "active" : ""}`}
              onClick={() => setTab(item)}
            >
              {item}
            </button>
          ))}
        </nav>

        <div className="pc-content">
          {tab !== "Results Review" ? <ChartSection title={tab} data={data} /> : <>
          <div className="pc-section">
            <div className="pc-section-head">Results Review - Radiology</div>
            <table className="pc-table">
              <thead><tr><th>Event date</th><th>Procedure</th><th>Status</th><th>Accession</th><th></th></tr></thead>
              <tbody>
                <tr className="pending">
                  <td>{m.study.dateIso} 14:32</td>
                  <td>{m.study.StudyDescription}</td>
                  <td>Completed / Unreported</td>
                  <td>{m.study.AccessionNumber}</td>
                  <td><button className="pc-btn" onClick={onOpenPacs}>View images</button></td>
                </tr>
                <tr>
                  <td>{c.prior?.date}</td>
                  <td>{c.prior?.title}</td>
                  <td>Auth (Verified)</td>
                  <td>RAD-20-031222</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="pc-columns">
            <div className="pc-section">
              <div className="pc-section-head">Order details</div>
              <div className="pc-kv"><span>Procedure:</span> {c.order?.text} (CPT {c.order?.cpt})</div>
              <div className="pc-kv"><span>Reason:</span> {c.order?.reason}</div>
              <div className="pc-kv"><span>Ordered by:</span> {c.order?.requester}</div>
              <div className="pc-kv"><span>Order date:</span> {c.order?.authoredOn}</div>

              <div className="pc-section-head">Prior report</div>
              <pre className="pc-report">{c.prior?.conclusion}</pre>
              <div className="pc-kv muted">{c.prior?.performer} · {c.prior?.date}</div>
            </div>

            <div className="pc-section">
              <div className="pc-section-head">Laboratory - recent</div>
              <table className="pc-table labs">
                <tbody>
                  {c.labs.map((l) => (
                    <tr key={l.name}><td>{l.name}</td><td>{l.value} {l.unit}</td><td className="muted">({l.range})</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="pc-section-head">Medication list</div>
              <ul className="pc-meds">{c.meds.map((mm) => <li key={mm}>{mm}</li>)}</ul>
              <div className="pc-section-head">Problems</div>
              <ul className="pc-meds">{c.conditions.map((p) => <li key={p.code}>{p.text} ({p.code})</li>)}</ul>
            </div>
          </div>
          </>}
        </div>
      </div>
    </div>
  );
}
