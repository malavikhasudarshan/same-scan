import type { Inventory, Manifest } from "../types";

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
 * Demo panel of 5 completed blinded reads. In production these come from the
 * reader portal; counts are computed against the pre-registered criterion.
 */
const READS: Read[] = [
  {
    id: "R-01", setting: "Academic medical center", subspecialty: "Thoracic", years: 14, state: "OH",
    readDate: "2026-11-18", minutes: 9,
    excerpt: "2.3 cm solid nodule, posterior left lower lobe, suspicious for primary lung malignancy. PET/CT recommended.",
    flagged: true,
  },
  {
    id: "R-02", setting: "Private practice", subspecialty: "General", years: 22, state: "TX",
    readDate: "2026-11-19", minutes: 6,
    excerpt: "Left lower lobe mass measuring 2.4 cm abutting the pleura. Tissue sampling advised.",
    flagged: true,
  },
  {
    id: "R-03", setting: "Teleradiology group", subspecialty: "General", years: 8, state: "FL",
    readDate: "2026-11-19", minutes: 7,
    excerpt: "22 mm nodule left lung base posteriorly. Short-interval follow-up vs PET depending on priors.",
    flagged: true,
  },
  {
    id: "R-04", setting: "Community hospital", subspecialty: "Emergency", years: 11, state: "WA",
    readDate: "2026-11-20", minutes: 4,
    excerpt: "Right-sided pulmonary mass, further characterization advised. Moderate emphysema. No other acute abnormality.",
    flagged: false,
  },
  {
    id: "R-05", setting: "Academic medical center", subspecialty: "Thoracic", years: 17, state: "PA",
    readDate: "2026-11-21", minutes: 11,
    excerpt: "Posterior left lower lobe nodule, 2.2 x 2.0 cm, spiculated margin. Highly suspicious; recommend oncologic workup.",
    flagged: true,
  },
];

export function ResultsView({ inventory, manifest }: Props) {
  const flaggedCount = READS.filter((r) => r.flagged).length;
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem("samescan-report") ?? "null"); } catch { return null; }
  })();

  return (
    <div className="results">
      <div className="res-head">
        <div>
          <h2>Same Scan results: case {inventory.case}</h2>
          <p className="res-crit">
            Pre-registered criterion, agreed with counsel before any read: a nodule reported at the
            disputed location (posterior left lung) on {manifest.study.StudyDescription},{" "}
            {manifest.study.dateIso}.
          </p>
        </div>
        <div className="res-count">
          <div className="res-count-big">{flaggedCount} of {READS.length}</div>
          <div className="res-count-sub">readers flagged the finding</div>
          <div className="res-count-note">{READS.length} of {READS.length} assigned reads completed</div>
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
          {READS.map((r) => (
            <tr key={r.id} className={r.flagged ? "hit" : "miss"}>
              <td><b>{r.id}</b></td>
              <td>{r.setting}</td>
              <td>{r.subspecialty}</td>
              <td>{r.years}</td>
              <td>{r.state}</td>
              <td><code>{inventory.packageHash.slice(0, 10)}…</code> ✓</td>
              <td>{r.readDate}</td>
              <td>{r.minutes} min</td>
              <td className="res-excerpt">{r.excerpt}</td>
              <td>{r.flagged ? <span className="chip verified">YES</span> : <span className="chip missing">NO</span>}</td>
            </tr>
          ))}
          {saved?.text && (
            <tr className="own">
              <td><b>R-06</b></td>
              <td colSpan={5}>This workstation (demo read, signed {new Date(saved.signedAt).toLocaleString()})</td>
              <td>{new Date(saved.signedAt).toISOString().slice(0, 10)}</td>
              <td>-</td>
              <td className="res-excerpt">{saved.text.slice(0, 160)}{saved.text.length > 160 ? "…" : ""}</td>
              <td><span className="chip partial">PENDING</span></td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="res-notes">
        <p>
          Every reader received the identical checksummed package (hash above) and encountered the case
          within a routine worklist. Reads were performed without access to the original report, the
          outcome, or the allegation.
        </p>
        <p>
          All readers consented in advance to be identified and examined under oath if the matter
          proceeds. Identities are held under seal pending a request from counsel; standard hourly
          rates apply for deposition and trial testimony.
        </p>
        <p>
          This count is delivered together with the case inventory, including the items that could not
          be reconstructed, so the panel result can be weighed against any gaps in the replication.
        </p>
      </div>
    </div>
  );
}
