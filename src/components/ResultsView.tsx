import type { Inventory, Manifest } from "../types";
import { downloadText, readReport } from "../reports";

interface Props {
  inventory: Inventory;
  manifest: Manifest;
}

interface Read {
  id: string;
  setting: string;
  subspecialty: string;
  years: number;
  state: string;
  readDate: string;
  minutes: number;
  excerpt: string;
  flagged: boolean;
}

/**
 * Demo panel of 10 completed blinded reads. In production these come from the
 * reader portal; counts are computed against the pre-registered criterion.
 * Excerpts are built from the expert-annotation ground truth in the manifest
 * so they always match the loaded case.
 */
function buildReads(manifest: Manifest): Read[] {
  const n = manifest.nodule;
  const mm = n.eqDiamMm ?? 6;
  const side = n.side ?? "right";
  const loc = `${side} lung`;
  return [
    {
      id: "R-01", setting: "Academic medical center", subspecialty: "Thoracic", years: 14, state: "OH",
      readDate: "2026-11-18", minutes: 11,
      excerpt: `Approximately ${mm} mm nodule, ${loc} (image ${n.centerSlice + 1}). Comparison with prior CT and follow-up assessment recommended.`,
      flagged: true,
    },
    {
      id: "R-02", setting: "Private practice", subspecialty: "General", years: 22, state: "TX",
      readDate: "2026-11-19", minutes: 6,
      excerpt: "No focal consolidation, pleural effusion, or pneumothorax. No suspicious pulmonary mass identified.",
      flagged: false,
    },
    {
      id: "R-03", setting: "Teleradiology group", subspecialty: "General", years: 8, state: "FL",
      readDate: "2026-11-19", minutes: 5,
      excerpt: "Mild airway wall thickening consistent with known COPD. No acute cardiopulmonary abnormality.",
      flagged: false,
    },
    {
      id: "R-04", setting: "Community hospital", subspecialty: "Emergency", years: 11, state: "WA",
      readDate: "2026-11-20", minutes: 4,
      excerpt: "No acute abnormality. Clinical correlation recommended for persistent symptoms.",
      flagged: false,
    },
    {
      id: "R-05", setting: "Academic medical center", subspecialty: "Thoracic", years: 17, state: "PA",
      readDate: "2026-11-21", minutes: 13,
      excerpt: `Subtle ${mm} mm nodule in the ${loc}. Recommend follow-up CT; correlate with any prior imaging.`,
      flagged: true,
    },
    {
      id: "R-06", setting: "Teleradiology group", subspecialty: "General", years: 15, state: "AZ",
      readDate: "2026-11-21", minutes: 7,
      excerpt: "Clear lungs bilaterally. Stable-appearing mediastinum. No acute findings to report.",
      flagged: false,
    },
    {
      id: "R-07", setting: "Community hospital", subspecialty: "Thoracic", years: 9, state: "MN",
      readDate: "2026-11-22", minutes: 12,
      excerpt: `Small ${mm} mm pulmonary nodule, ${loc}. Fleischner follow-up per risk category; prior comparison advised.`,
      flagged: true,
    },
    {
      id: "R-08", setting: "Private practice", subspecialty: "Body imaging", years: 19, state: "GA",
      readDate: "2026-11-22", minutes: 8,
      excerpt: "Mild dependent atelectasis. No consolidation or effusion. Otherwise unremarkable chest CT.",
      flagged: false,
    },
    {
      id: "R-09", setting: "Academic medical center", subspecialty: "Cardiothoracic", years: 6, state: "MA",
      readDate: "2026-11-23", minutes: 14,
      excerpt: `Faint ${mm} mm opacity in the ${loc} (image ${n.centerSlice + 1}); indeterminate, follow-up imaging suggested.`,
      flagged: true,
    },
    {
      id: "R-10", setting: "Veterans hospital", subspecialty: "General", years: 26, state: "CO",
      readDate: "2026-11-24", minutes: 5,
      excerpt: "Emphysematous changes consistent with smoking history. No dominant mass or acute process.",
      flagged: false,
    },
  ];
}

export function ResultsView({ inventory, manifest }: Props) {
  const reads = buildReads(manifest);
  const flaggedCount = reads.filter((r) => r.flagged).length;
  const n = manifest.nodule;
  const stored = (() => {
    try { return { report: readReport(manifest.study.StudyInstanceUID), error: "" }; }
    catch (e) { return { report: null, error: `Cannot read the locally saved report: ${String(e)}` }; }
  })();
  const saved = stored.report;
  const exportResults = () => {
    const rows = [
      ["SIMULATED PANEL ONLY", "Reader", "Setting", "Flagged", "Illustrative report"],
      ...reads.map(r => ["Not actual observations", r.id, r.setting, r.flagged ? "Yes" : "No", r.excerpt]),
    ];
    downloadText("same-scan-simulated-results.csv", rows.map(row => row.map(v => `"${v.replace(/"/g, '""')}"`).join(",")).join("\r\n"), "text/csv");
  };

  return (
    <div className="results">
      <div className="demo-notice"><b>SIMULATED PANEL</b> · Fictional readers, reports and delivery records. These counts are illustrative, not measured miss rates.
        <button onClick={exportResults}>Export simulated results CSV</button>
      </div>
      <div className="res-head">
        <div>
          <h2>Same Scan results: case {inventory.case}</h2>
          <p className="res-crit">
            Example criterion to define before reads: a nodule reported at the
            annotated location ({n.side ?? "right"} lung, image {n.centerSlice + 1}) on{" "}
            {manifest.study.StudyDescription}. Annotation size: approximately{" "}
            {n.eqDiamMm ?? "~"} mm area-equivalent diameter from one expert's contour.
          </p>
        </div>
        <div className="res-count">
          <div className="res-count-big">{flaggedCount} of {reads.length}</div>
          <div className="res-count-sub">simulated readers flagged the finding</div>
          <div className="res-count-note">Illustrative count only</div>
        </div>
      </div>

      <table className="res-table">
        <thead>
          <tr>
            <th>Reader</th>
            <th>Practice setting</th>
            <th>Subspecialty</th>
            <th>Yrs</th>
            <th>State</th>
            <th>Package received</th>
            <th>Read date</th>
            <th>Time</th>
            <th>Report excerpt</th>
            <th>Flagged</th>
          </tr>
        </thead>
        <tbody>
          {reads.map((r) => (
            <tr key={r.id} className={r.flagged ? "hit" : "miss"}>
              <td><b>{r.id}</b></td>
              <td>{r.setting}</td>
              <td>{r.subspecialty}</td>
              <td>{r.years}</td>
              <td>{r.state}</td>
              <td><details><summary><code>{inventory.packageHash.slice(0, 10)}…</code></summary>
                <p>Illustrative receipt, not a delivery audit. Bundled packet:</p>
                <ul><li>{manifest.study.instanceCount} CT images</li><li>Fictional order, note, medications and labs</li><li>Fictional prior report only; prior pixels missing</li></ul>
                <p>Original report and outcome withheld. The displayed hash covers the image-series manifest, not a signed complete packet.</p>
              </details></td>
              <td>{r.readDate}</td>
              <td>{r.minutes} min</td>
              <td className="res-excerpt">{r.excerpt}</td>
              <td>{r.flagged ? <span className="chip verified">YES</span> : <span className="chip missing">NO</span>}</td>
            </tr>
          ))}
          {saved?.text && (
            <tr className="own">
              <td><b>R-11</b></td>
              <td colSpan={5}>This browser only · {saved.signedAt ? "Signed" : "Draft"} · Excluded from simulated count</td>
              <td>{saved.savedAt.slice(0, 10)}</td>
              <td>-</td>
              <td className="res-excerpt">{saved.text.slice(0, 160)}{saved.text.length > 160 ? "…" : ""}</td>
              <td><span className="chip partial">PENDING</span></td>
            </tr>
          )}
        </tbody>
      </table>
      {stored.error && <p role="alert">{stored.error}</p>}

      <div className="res-notes">
        <p>
          No independent panel reads have been conducted for this demo. Routine worklist rows are
          illustrative; only the bundled CT can be opened.
        </p>
        <p>
          Proposed workflow: readers would consent in advance to identification and questioning.
          Contracts, secure identity management and testimony arrangements are not implemented.
        </p>
        <p>
          Panel counts alone do not establish standard of care or admissibility. A real study would
          need a defined protocol, suitable reader sampling and documented reconstruction gaps.
        </p>
      </div>
    </div>
  );
}
