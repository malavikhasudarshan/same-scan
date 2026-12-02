import { useEffect, useState } from "react";
import type { CaseData, EhrSkin, PacsSkin } from "./types";
import { loadCase } from "./data";
import { DemoBar } from "./components/DemoBar";
import { InventoryDrawer } from "./components/InventoryDrawer";
import { EpicChart } from "./ehr/EpicChart";
import { CernerChart } from "./ehr/CernerChart";
import { MeditechChart } from "./ehr/MeditechChart";
import { PacsView } from "./pacs/PacsView";

export default function App() {
  const [data, setData] = useState<CaseData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"pacs" | "ehr">("ehr");
  const [ehrSkin, setEhrSkin] = useState<EhrSkin>("epic");
  const [pacsSkin, setPacsSkin] = useState<PacsSkin>("sectra");
  const [reveal, setReveal] = useState(false);
  const [invOpen, setInvOpen] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);

  useEffect(() => {
    loadCase().then(setData).catch((e) => setError(String(e)));
  }, []);

  if (error)
    return (
      <div className="boot">
        <p>Failed to load case package: {error}</p>
        <p>Run <code>npm run fetch-case</code> (or <code>npm run generate-case</code>) first.</p>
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
        Replicated read environment — context frozen at T₀ ={" "}
        {data.manifest.study.dateIso} 14:32 (receipt-log verified) · blinded reader sees
        pseudonymous patient only
      </div>
      <main className="stage">
        {view === "ehr" ? (
          ehrSkin === "epic" ? (
            <EpicChart data={data} onOpenPacs={openInPacs} />
          ) : ehrSkin === "cerner" ? (
            <CernerChart data={data} onOpenPacs={openInPacs} />
          ) : (
            <MeditechChart data={data} onOpenPacs={openInPacs} />
          )
        ) : (
          <PacsView
            skin={pacsSkin}
            data={data}
            reveal={reveal}
            studyOpen={studyOpen}
            setStudyOpen={setStudyOpen}
          />
        )}
      </main>
      <InventoryDrawer open={invOpen} onClose={() => setInvOpen(false)} inventory={data.inventory} manifest={data.manifest} />
      <footer className="disclaimer">
        All patients and data are synthetic or de-identified public research data. Interface skins are
        generic vendor-inspired look-alikes for demonstration only — not affiliated with or endorsed by Epic,
        Oracle Health, MEDITECH, Sectra, Philips, or Visage. Imaging derived from LIDC-IDRI (TCIA), CC BY 3.0.
      </footer>
    </div>
  );
}
