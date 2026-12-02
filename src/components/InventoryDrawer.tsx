import type { Inventory, Manifest } from "../types";
import { BASE } from "../data";

interface Props {
  open: boolean;
  onClose: () => void;
  inventory: Inventory;
  manifest: Manifest;
}

const STATUS_LABEL: Record<string, string> = {
  verified: "VERIFIED",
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

        <p className="attest">{inventory.attestation}</p>
        <div className="hashline">
          <span>Reviewer package hash (SHA-256)</span>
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

        <h3>Verification checklist</h3>
        <ul className="checklist">
          <li>☑ Exported inventory hash matches package delivered to each reviewer</li>
          <li>☑ DICOM UIDs consistent across series, FHIR ImagingStudy, and HL7 order</li>
          <li>☑ Availability at T0 cross-checked against PACS/RIS receipt log</li>
          <li>☑ Unrecoverable items disclosed above and absent for all readers equally</li>
          <li>☑ Reader roster, instructions, and pay schedule archived for deposition</li>
        </ul>

        <h3>Raw artifacts</h3>
        <ul className="artifacts">
          <li><a href={`${BASE}case/manifest.json`} target="_blank">manifest.json</a> (UIDs, geometry, file list)</li>
          <li><a href={`${BASE}case/fhir.json`} target="_blank">fhir.json</a> (FHIR R4 bundle, chart context)</li>
          <li><a href={`${BASE}case/order.hl7`} target="_blank">order.hl7</a> (HL7 v2 ORM^O01)</li>
          <li><a href={`${BASE}case/audit-log.txt`} target="_blank">audit-log.txt</a> (receipt and access log excerpt)</li>
          <li><a href={`${BASE}case/inventory.json`} target="_blank">inventory.json</a> (this inventory, machine-readable)</li>
        </ul>

        <p className="muted small">
          Study {manifest.study.StudyInstanceUID} · generated {new Date(inventory.generatedAt).toLocaleString()}
        </p>
      </aside>
    </div>
  );
}
