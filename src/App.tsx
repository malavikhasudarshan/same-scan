import { useEffect, useRef, useState } from "react";
import type { CaseData, EhrSkin, PacsSkin } from "./types";
import { loadCase } from "./data";
import { DemoBar } from "./components/DemoBar";
import { InventoryDrawer } from "./components/InventoryDrawer";
import { ResultsView } from "./components/ResultsView";
import { EpicChart } from "./ehr/EpicChart";
import { CernerChart } from "./ehr/CernerChart";
import { MeditechChart } from "./ehr/MeditechChart";
import { PacsView } from "./pacs/PacsView";

export default function App() {
  const [data, setData] = useState<CaseData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"pacs" | "ehr" | "results">("ehr");
  const [ehrSkin, setEhrSkin] = useState<EhrSkin>("epic");
  const [pacsSkin, setPacsSkin] = useState<PacsSkin>("sectra");
  const [reveal, setReveal] = useState(false);
  const [invOpen, setInvOpen] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = (msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1600);
  };

  useEffect(() => {
    loadCase().then(setData).catch((e) => setError(String(e)));
  }, []);

  if (error)
    return (
      <div className="boot">
        <p>Failed to load case package: {error}</p>
        <p>Reload to retry. If the problem persists, the published case package needs to be checked.</p>
        <button onClick={() => window.location.reload()}>Reload case</button>
      </div>
    );
  if (!data) return <div className="boot">Loading case package…</div>;

  const openInPacs = () => {
    setView("pacs");
    setStudyOpen(true);
  };

  return (
    <div className="app">
      <DemoBar
        view={view}
        setView={setView}
        ehrSkin={ehrSkin}
        setEhrSkin={setEhrSkin}
        pacsSkin={pacsSkin}
        setPacsSkin={setPacsSkin}
        reveal={reveal}
        setReveal={setReveal}
        mode={data.mode}
        onInventory={() => setInvOpen(true)}
      />
      <div className="ribbon">
        Demonstration only · Public research CT with fictional clinical context · {data.manifest.study.dateIso}.
        Original report and later outcome are withheld. Counsel controls are for presentation, not secure access control.
      </div>
      <main className="stage">
        {view === "ehr" ? (
          ehrSkin === "epic" ? (
            <EpicChart data={data} onOpenPacs={openInPacs} notify={notify} />
          ) : ehrSkin === "cerner" ? (
            <CernerChart data={data} onOpenPacs={openInPacs} notify={notify} />
          ) : (
            <MeditechChart data={data} onOpenPacs={openInPacs} notify={notify} />
          )
        ) : view === "results" ? (
          <ResultsView inventory={data.inventory} manifest={data.manifest} />
        ) : (
          <PacsView
            skin={pacsSkin}
            data={data}
            reveal={reveal}
            studyOpen={studyOpen}
            setStudyOpen={setStudyOpen}
            notify={notify}
          />
        )}
      </main>
      {toast && <div className="toast">{toast}</div>}
      <InventoryDrawer open={invOpen} onClose={() => setInvOpen(false)} inventory={data.inventory} manifest={data.manifest} />
      <footer className="disclaimer">
        All patients and clinical data are synthetic or de-identified public research data. Interface skins
        are generic look-alikes for demonstration purposes and are not affiliated with or endorsed by Epic,
        Oracle Health, MEDITECH, Sectra, Philips, or Visage. Imaging: LIDC-IDRI via TCIA, CC BY 3.0.
      </footer>
    </div>
  );
}
