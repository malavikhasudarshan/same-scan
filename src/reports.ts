export interface SavedReport {
  text: string;
  savedAt: string;
  signedAt: string | null;
}

export function reportKey(studyUid: string) {
  return `samescan-report:${studyUid}`;
}

export function readReport(studyUid: string): SavedReport | null {
  const raw = localStorage.getItem(reportKey(studyUid));
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (typeof value !== "object" || value === null ||
      !("text" in value) || typeof value.text !== "string" ||
      !("savedAt" in value) || typeof value.savedAt !== "string" ||
      !("signedAt" in value) || !(value.signedAt === null || typeof value.signedAt === "string")) {
    throw new Error("The saved demo report is invalid.");
  }
  return { text: value.text, savedAt: value.savedAt, signedAt: value.signedAt };
}

export function downloadText(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
