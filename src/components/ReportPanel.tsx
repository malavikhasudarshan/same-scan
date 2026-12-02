import { useState } from "react";
import type { Manifest } from "../types";
import { downloadText, readReport, reportKey } from "../reports";

interface Props {
  onClose: () => void;
  notify: (msg: string) => void;
  manifest: Manifest;
}

/**
 * Blinded-read report entry. Saved locally in the prototype; in production the
 * signed report is transmitted to Same Scan and stays outside the clinical record.
 */
export function ReportPanel({ onClose, notify, manifest }: Props) {
  const [storageError, setStorageError] = useState("");
  const saved = (() => {
    try { return readReport(manifest.study.StudyInstanceUID); }
    catch (e) { return { text: "", savedAt: "", signedAt: null, error: String(e) }; }
  })();
  const [text, setText] = useState<string>(saved?.text ?? "");
  const [signed, setSigned] = useState<boolean>(!!saved?.signedAt);

  const save = (final: boolean) => {
    if (!text.trim()) {
      notify("Enter findings and an impression before signing");
      return;
    }
    try {
      localStorage.setItem(reportKey(manifest.study.StudyInstanceUID), JSON.stringify({
        text: text.trim(), savedAt: new Date().toISOString(), signedAt: final ? new Date().toISOString() : null,
      }));
      setSigned(final);
      setStorageError("");
      notify(final ? "Demo report signed and saved in this browser. No report was transmitted." : "Draft saved in this browser.");
      onClose();
    } catch (e) { setStorageError(`Could not save report: ${String(e)}. Download a copy instead.`); }
  };

  return (
    <div className="report-scrim" onClick={onClose}>
      <div className="report-panel" onClick={(e) => e.stopPropagation()}>
        <header>
          <h3>Report: {manifest.study.StudyDescription}, Acc {manifest.study.AccessionNumber}</h3>
          <button onClick={onClose}>✕</button>
        </header>
        {(storageError || (saved && "error" in saved)) && <p role="alert" className="form-error">{storageError || (saved && "error" in saved ? saved.error : "")}</p>}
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
          <button onClick={() => downloadText("same-scan-report.txt", text)}>Download</button>
          <button onClick={() => save(false)}>Save draft</button>
          <button className="sign-btn" onClick={() => save(true)}>Sign final report</button>
        </footer>
      </div>
    </div>
  );
}
