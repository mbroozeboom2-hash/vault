import Link from "next/link";
import { notFound } from "next/navigation";
import CopyButton from "@/components/CopyButton";
import { CONCEPTS, TYPE_LABELS, getAsset, getConcept } from "@/lib/data";

export function generateStaticParams() {
  return CONCEPTS.map((c) => ({ code: c.code }));
}

export default async function ConceptPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const concept = getConcept(code);
  if (!concept) notFound();
  const assets = concept.assets.map(getAsset).filter((a) => a !== undefined);
  const buildPrompt = [
    `vault:build ${concept.code} in een lege place`,
    "",
    ...assets.map((a, i) => `${i + 1}. ${a.code} – ${a.name}`),
    "",
    "Volg de blueprint en test daarna in Play-modus.",
  ].join("\n");

  return (
    <div className="wrap narrow" style={{ flexDirection: "column" }}>
      <div className="panel" style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="badge" style={{ alignSelf: "flex-start" }}>Game-concept</span>
          <h1 style={{ margin: 0, fontSize: 28 }}>{concept.name}</h1>
          <p className="muted" style={{ margin: 0 }}>{concept.pitch ?? "Pitch volgt: Claude vult dit in vanuit de game."}</p>
          <code>{concept.code}</code>
        </div>
        <CopyButton text={buildPrompt} label="Kopieer bouwopdracht" className="btn primary" />
      </div>

      <div className="panel">
        <h2>Assets in dit concept</h2>
        <div className="table-box">
          <table style={{ minWidth: 480 }}>
            <thead><tr><th>Code</th><th>Naam</th><th>Type</th></tr></thead>
            <tbody>
              {assets.map((a) => (
                <tr key={a.code}>
                  <td><Link href={`/asset/${a.code}`}><code>{a.code}</code></Link></td>
                  <td>{a.name}</td>
                  <td>{TYPE_LABELS[a.type].single}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <h2>Bouwopdracht – de hele game in één keer</h2>
        <pre className="prompt">{buildPrompt}</pre>
      </div>
    </div>
  );
}
