import { useState } from "react";
import type { CaseData } from "../types";
import { ChartSection } from "./ChartSection";

interface Props {
  data: CaseData;
  onOpenPacs: () => void;
  notify: (msg: string) => void;
}

/** Epic Hyperspace/Hyperdrive-inspired chart review (generic look-alike). */
export function EpicChart({ data, onOpenPacs }: Props) {
  const c = data.chart;
  const m = data.manifest;
  const [tab, setTab] = useState("Imaging");
  return (
    <div className="ehr skin-epic">
      {/* storyboard */}
      <aside className="epic-storyboard">
        <div className="sb-avatar">{c.patient.name.split(",")[0][0]}</div>
        <div className="sb-name">{c.patient.name}</div>
        <div className="sb-line">{c.patient.age} y.o. {c.patient.sex === "M" ? "Male" : "Female"}</div>
        <div className="sb-line">DOB {c.patient.dob}</div>
        <div className="sb-line">MRN {c.patient.mrn}</div>
        <div className="sb-chip allergy">⚠ Allergies: {c.allergies.join(", ")}</div>
        <div className="sb-section">
          <h4>Problem List</h4>
          {c.conditions.map((p) => <div key={p.code} className="sb-line">• {p.text}</div>)}
        </div>
        <div className="sb-section">
          <h4>Care Team</h4>
          <div className="sb-line">P. Nguyen, MD · Pulm</div>
          <div className="sb-line">PCP: L. Whitfield, MD</div>
        </div>
      </aside>

      <div className="epic-main">
        <div className="epic-tabs">
          {["Encounters", "Notes", "Labs", "Imaging", "Orders", "Medications", "Cardiology", "Media"].map((t) => (
            <button
              key={t}
              className={`etab ${t === tab ? "active" : ""}`}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>

        {tab !== "Imaging" ? <ChartSection title={tab} data={data} /> : <div className="epic-content">
          <section className="panel">
            <h3>Imaging</h3>
            <table className="grid">
              <thead><tr><th>Date</th><th>Exam</th><th>Status</th><th>Accession</th><th></th></tr></thead>
              <tbody>
                <tr className="pending">
                  <td>{m.study.dateIso}</td>
                  <td>{m.study.StudyDescription}</td>
                  <td><b>Final images available, report pending</b></td>
                  <td>{m.study.AccessionNumber}</td>
                  <td><button className="epic-btn" onClick={onOpenPacs}>Open images</button></td>
                </tr>
                <tr>
                  <td>{c.prior?.date}</td>
                  <td>{c.prior?.title}</td>
                  <td>Final</td>
                  <td>RAD-20-031222</td>
                  <td></td>
                </tr>
              </tbody>
            </table>

            <div className="order-box">
              <h4>Order detail · CPT {c.order?.cpt}</h4>
              <p><b>Reason for exam:</b> {c.order?.reason}</p>
              <p><b>Ordering provider:</b> {c.order?.requester} · {c.order?.authoredOn}</p>
            </div>

            <div className="report-box">
              <h4>Prior report: {c.prior?.title} ({c.prior?.date})</h4>
              <pre>{c.prior?.conclusion}</pre>
              <div className="signer">Electronically signed · {c.prior?.performer}</div>
            </div>
          </section>

          <section className="panel">
            <h3>Snapshot</h3>
            <div className="note-box">
              <h4>Last pulmonology note</h4>
              <pre>{m.readingContext.note}</pre>
            </div>
            <h4 className="labs-h">Recent labs (2021-10-05)</h4>
            <table className="grid labs">
              <thead><tr><th>Test</th><th>Value</th><th>Ref</th></tr></thead>
              <tbody>
                {c.labs.map((l) => (
                  <tr key={l.name}><td>{l.name}</td><td>{l.value} {l.unit}</td><td>{l.range}</td></tr>
                ))}
              </tbody>
            </table>
            <h4 className="labs-h">Active medications</h4>
            <ul className="med-list">{c.meds.map((mm) => <li key={mm}>{mm}</li>)}</ul>
          </section>
        </div>}
      </div>
    </div>
  );
}
