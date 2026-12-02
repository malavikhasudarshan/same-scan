import type { CaseData } from "../types";

export function ChartSection({ title, data }: { title: string; data: CaseData }) {
  const c = data.chart;
  const key = title.toLowerCase();
  return (
    <section className="chart-detail">
      <h3>{title}</h3>
      {/notes|documentation|histories|encounters/.test(key) ? (
        <><p>Outpatient pulmonology · {c.order?.authoredOn}</p><pre>{data.manifest.readingContext.note}</pre></>
      ) : /labs/.test(key) ? (
        <table className="grid"><thead><tr><th>Test</th><th>Result</th><th>Reference</th></tr></thead>
          <tbody>{c.labs.map(l => <tr key={l.name}><td>{l.name}</td><td>{l.value} {l.unit}</td><td>{l.range}</td></tr>)}</tbody></table>
      ) : /medication|mar/.test(key) ? (
        <><ul>{c.meds.map(m => <li key={m}>{m}</li>)}</ul><p>Home medication list only. No medication administration record is included in this packet.</p></>
      ) : /problem/.test(key) ? (
        <table className="grid"><thead><tr><th>Problem</th><th>Code</th><th>Onset</th></tr></thead>
          <tbody>{c.conditions.map(p => <tr key={p.code}><td>{p.text}</td><td>{p.code}</td><td>{p.onset}</td></tr>)}</tbody></table>
      ) : /allerg/.test(key) ? (
        <ul>{c.allergies.map(a => <li key={a}>{a}</li>)}</ul>
      ) : /order/.test(key) ? (
        <><h4>{c.order?.text} · CPT {c.order?.cpt}</h4><p>{c.order?.reason}</p>
          <p>Ordered by {c.order?.requester} on {c.order?.authoredOn}</p><p>Accession: {c.order?.accession}</p></>
      ) : (
        <p>No {title.toLowerCase()} records are included in this reconstructed packet. Missing content is not evidence that no such records existed.</p>
      )}
    </section>
  );
}
