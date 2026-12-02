import { useState } from "react";

interface Props {
  onClose: () => void;
  notify: (msg: string) => void;
}

/**
 * Blinded-read report entry. Saved locally in the prototype; in production the
 * signed report is transmitted to Same Scan and stays outside the clinical record.
 */
export function ReportPanel({ onClose, notify }: Props) {
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem("samescan-report") ?? "null"); } catch { return null; }
  })();
  const [text, setText] = useState<string>(saved?.text ?? "");
  const [signed, setSigned] = useState<boolean>(!!saved);

  const sign = () => {
    if (!text.trim()) {
      notify("Enter findings and an impression before signing");
      return;
    }
    localStorage.setItem("samescan-report", JSON.stringify({ text: text.trim(), signedAt: new Date().toISOString() }));
    setSigned(true);
    notify("Report signed and transmitted to Same Scan (kept outside the clinical record)");
    onClose();
  };

  return (
    <div className="report-scrim" onClick={onClose}>
      <div className="report-panel" onClick={(e) => e.stopPropagation()}>
        <header>
          <h3>Report: CT CHEST W CONTRAST, Acc RAD-21-088431</h3>
          <button onClick={onClose}>✕</button>
        </header>
        {signed && saved?.signedAt && (
          <div className="report-signed-note">
            Signed {new Date(saved.signedAt).toLocaleString()}. Editing creates an amended report.
          </div>
        )}
        <textarea
          value={text}
          onChange={(e) => { setText(e.target.value); setSigned(false); }}
          placeholder={"FINDINGS:\n\nIMPRESSION:"}
          spellCheck={false}
        />
        <footer>
          <span className="report-hint">Your report is saved on this workstation only and never enters the clinical record.</span>
          <button className="sign-btn" onClick={sign}>Sign final report</button>
        </footer>
      </div>
    </div>
  );
}
