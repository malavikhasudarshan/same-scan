import { useState } from "react";
import type { WorklistRow } from "../types";

interface Props {
  rows: WorklistRow[];
  reveal: boolean;
  onOpen: () => void;
  title?: string;
}

/** Vendor-neutral worklist table; chrome/colors come from the enclosing skin class. */
export function Worklist({ rows, reveal, onOpen, title }: Props) {
  const [blocked, setBlocked] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<WorklistRow | null>(null);
  const filtered = rows.filter(r => `${r.patient} ${r.mrn} ${r.accession} ${r.exam}`.toLowerCase().includes(query.toLowerCase()));

  const click = (r: WorklistRow) => {
    if (r.index) onOpen();
    else {
      setBlocked(r.accession);
    }
  };

  return (
    <div className="worklist">
      <div className="wl-head">
        <span>{title ?? "Unread worklist"}</span>
        <input aria-label="Search worklist" placeholder="Search patient, exam or accession" value={query} onChange={e => setQuery(e.target.value)} />
        <button disabled={!selected} onClick={() => selected && click(selected)}>Open selected</button>
        <span className="wl-count">{filtered.length} studies</span>
      </div>
      <table>
        <thead>
          <tr>
            <th>Patient</th><th>MRN</th><th>Accession</th><th>Exam</th><th>Date/Time</th><th>Priors</th><th>Status</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((r) => (
            <tr
              key={r.accession}
              className={`${r.index && reveal ? "injected" : ""} ${blocked === r.accession ? "blocked" : ""} ${selected?.accession === r.accession ? "selected" : ""}`}
              tabIndex={0}
              onClick={() => setSelected(r)}
              onDoubleClick={() => click(r)}
              onKeyDown={e => { if (e.key === "Enter") click(r); }}
            >
              <td>{r.patient}{r.index && reveal && <span className="inj-tag">INJECTED</span>}</td>
              <td>{r.mrn}</td>
              <td>{r.accession}</td>
              <td>{r.exam}</td>
              <td>{r.datetime}</td>
              <td>{r.priors}</td>
              <td>{blocked === r.accession ? "(routine case, not part of this demo)" : r.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="wl-foot">Double-click, press Enter, or select a study and choose Open selected. Only CARTER has bundled images; other rows illustrate workflow.</div>
    </div>
  );
}
