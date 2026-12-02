import type { Inventory, Manifest } from "../types";
import { caseArtifactUrl } from "../data";

interface Props {
  open: boolean;
  onClose: () => void;
  inventory: Inventory;
  manifest: Manifest;
}

const STATUS_LABEL: Record<string, string> = {
  verified: "BUNDLED",
  partial: "PARTIAL",
  missing: "NOT RECOVERED",
};

export function InventoryDrawer({ open, onClose, inventory, manifest }: Props) {
  if (!open) return null;
  return (
    <div className="drawer-scrim" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <header>
          <div>
            <h2>Case inventory: {inventory.case}</h2>
            <p className="muted">{inventory.title}</p>
          </div>
          <button onClick={onClose}>✕</button>
        </header>

        <p className="attest">Demonstration inventory. Imaging is public research data; clinical context, receipt logs and missing-record scenarios are fictional. No original clinical-system availability or reader delivery has been verified.</p>
        <div className="hashline">
          <span>Image-series manifest hash (SHA-256), not a digital signature</span>
          <code>{inventory.packageHash}</code>
        </div>

        <table className="inv-table">
          <thead>
            <tr><th>Item</th><th>Source / standard</th><th>SHA-256</th><th>Status</th></tr>
          </thead>
          <tbody>
            {inventory.items.map((it) => (
              <tr key={it.id} className={it.status}>
                <td>
                  {it.label}
                  {it.note && <div className="note">{it.note}</div>}
                </td>
                <td>{it.source}<div className="muted">{it.standard}</div></td>
                <td>{it.sha256 ? <code>{it.sha256.slice(0, 16)}…</code> : "n/a"}</td>
                <td><span className={`chip ${it.status}`}>{STATUS_LABEL[it.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3>Required for a real reconstruction (not completed here)</h3>
        <ul className="checklist">
          <li>Verify the complete packet actually delivered to each reviewer</li>
          <li>Validate DICOM, FHIR and order cross-references</li>
          <li>Establish availability using authentic PACS/RIS receipt and access logs</li>
          <li>Disclose unrecoverable material and its possible effect</li>
          <li>Archive consented reader roster, instructions and compensation terms</li>
        </ul>

        <h3>Raw artifacts</h3>
        <ul className="artifacts">
          <li><a href={caseArtifactUrl("manifest.json")} target="_blank">manifest.json</a> (UIDs, geometry, file list)</li>
          <li><a href={caseArtifactUrl("fhir.json")} target="_blank">fhir.json</a> (FHIR R4 bundle, chart context)</li>
          <li><a href={caseArtifactUrl("order.hl7")} target="_blank">order.hl7</a> (HL7 v2 ORM^O01)</li>
          <li><a href={caseArtifactUrl("audit-log.txt")} target="_blank">audit-log.txt</a> (fictional receipt and access log example)</li>
          <li><a href={caseArtifactUrl("inventory.json")} target="_blank">inventory.json</a> (this inventory, machine-readable)</li>
        </ul>

        <p className="muted small">
          Study {manifest.study.StudyInstanceUID} · generated {new Date(inventory.generatedAt).toLocaleString()}
        </p>
      </aside>
    </div>
  );
}
