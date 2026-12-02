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

  const click = (r: WorklistRow) => {
    if (r.index) onOpen();
    else {
      setBlocked(r.accession);
      setTimeout(() => setBlocked(null), 1200);
    }
  };

  return (
    <div className="worklist">
      <div className="wl-head">
        <span>{title ?? "Unread worklist"}</span>
        <span className="wl-count">{rows.length} studies</span>
      </div>
      <table>
        <thead>
          <tr>
            <th>Patient</th><th>MRN</th><th>Accession</th><th>Exam</th><th>Date/Time</th><th>Priors</th><th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.accession}
              className={`${r.index && reveal ? "injected" : ""} ${blocked === r.accession ? "blocked" : ""}`}
              onDoubleClick={() => click(r)}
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
      <div className="wl-foot">Double-click a study to open it. Only the replicated case opens in this build.</div>
    </div>
  );
}
