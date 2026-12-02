import type { CaseData } from "../types";

interface Props {
  data: CaseData;
  onOpenPacs: () => void;
  notify: (msg: string) => void;
}

/** MEDITECH Expanse-inspired web chart (generic look-alike). */
export function MeditechChart({ data, onOpenPacs, notify }: Props) {
  const c = data.chart;
  const m = data.manifest;
  return (
    <div className="ehr skin-meditech">
      <div className="mt-topbar">
        <span className="mt-logo">Expanse-style (demo)</span>
        <input
          className="mt-search"
          placeholder="Search chart…"
          readOnly
          onClick={() => notify("Chart search: static in this build")}
        />
        <span className="mt-user">rad_reviewer_03</span>
      </div>

      <div className="mt-patientbar">
        <div className="mt-pt-name">{c.patient.name}</div>
        <div className="mt-pt-meta">
          <span>{c.patient.age}y {c.patient.sex}</span>
          <span>DOB {c.patient.dob}</span>
          <span>MRN {c.patient.mrn}</span>
          <span className="mt-allergy">Allergy: {c.allergies.join(", ")}</span>
        </div>
      </div>

      <div className="mt-grid">
        <div className="mt-card wide">
          <div className="mt-card-head">Imaging</div>
          <div className="mt-row pending">
            <div>
              <b>{m.study.StudyDescription}</b>
              <div className="muted">{m.study.dateIso} 14:32 · Acc {m.study.AccessionNumber}</div>
            </div>
            <div className="mt-status">Completed, unreported</div>
            <button className="mt-btn" onClick={onOpenPacs}>Open in PACS</button>
          </div>
          <div className="mt-row">
            <div>
              <b>{c.prior?.title}</b>
              <div className="muted">{c.prior?.date} · Acc RAD-20-031222</div>
            </div>
            <div className="mt-status final">Final</div>
          </div>
          <div className="mt-reason">
            <b>Reason for exam:</b> {c.order?.reason}
            <div className="muted">Ordered {c.order?.authoredOn} by {c.order?.requester}</div>
          </div>
        </div>

        <div className="mt-card">
          <div className="mt-card-head">Prior report</div>
          <pre className="mt-report">{c.prior?.conclusion}</pre>
          <div className="muted">{c.prior?.performer} · {c.prior?.date}</div>
        </div>

        <div className="mt-card">
          <div className="mt-card-head">Clinical note</div>
          <pre className="mt-report">{m.readingContext.note}</pre>
        </div>

        <div className="mt-card">
          <div className="mt-card-head">Problems</div>
          <ul>{c.conditions.map((p) => <li key={p.code}>{p.text}</li>)}</ul>
          <div className="mt-card-head">Medications</div>
          <ul>{c.meds.map((mm) => <li key={mm}>{mm}</li>)}</ul>
        </div>

        <div className="mt-card">
          <div className="mt-card-head">Labs (2021-10-05)</div>
          <table className="mt-labs">
            <tbody>
              {c.labs.map((l) => (
                <tr key={l.name}><td>{l.name}</td><td>{l.value} {l.unit}</td><td className="muted">{l.range}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
