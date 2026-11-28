"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import CopyButton from "@/components/CopyButton";
import { getSupabase } from "@/lib/supabase";
import { TYPE_LABELS, type AssetType } from "@/lib/types";

type Concept = { code: string; name: string; pitch: string | null; blueprint: string | null };
type Step = { step: number; assets: { code: string; name: string; type: AssetType } | null };

export default function ConceptPage() {
  const { code } = useParams<{ code: string }>();
  const [concept, setConcept] = useState<Concept | null | undefined>(undefined);
  const [steps, setSteps] = useState<Step[]>([]);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !code) return;
    const c = decodeURIComponent(code).toUpperCase();
    (async () => {
      const { data } = await supabase.from("concepts").select("code,name,pitch,blueprint").eq("code", c).maybeSingle();
      setConcept((data as Concept | null) ?? null);
      const { data: s } = await supabase.from("concept_assets").select("step,assets(code,name,type)").eq("concept_code", c).order("step");
      setSteps((s ?? []) as unknown as Step[]);
    })();
  }, [code]);

  if (concept === undefined) return <div className="wrap"><div className="empty" style={{ width: "100%" }}>Laden…</div></div>;
  if (concept === null) {
    return <div className="wrap"><div className="empty" style={{ width: "100%" }}>Concept niet gevonden. <Link href="/concepten">Terug</Link></div></div>;
  }

  const assets = steps.map((s) => s.assets).filter((a): a is NonNullable<Step["assets"]> => !!a);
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
          {concept.pitch && <p className="muted" style={{ margin: 0 }}>{concept.pitch}</p>}
          <code>{concept.code}</code>
        </div>
        <CopyButton text={buildPrompt} label="Kopieer bouwopdracht" className="btn primary" />
      </div>

      {concept.blueprint && (
        <div className="panel">
          <h2>Blueprint</h2>
          <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>{concept.blueprint}</div>
        </div>
      )}

      <div className="panel">
        <h2>Assets in bouwvolgorde</h2>
        {assets.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>Nog geen assets gekoppeld.</p>
        ) : (
          <div className="table-box">
            <table style={{ minWidth: 480 }}>
              <thead><tr><th>Stap</th><th>Code</th><th>Naam</th><th>Type</th></tr></thead>
              <tbody>
                {assets.map((a, i) => (
                  <tr key={a.code}>
                    <td>{i + 1}</td>
                    <td><Link href={`/asset/${a.code}`}><code>{a.code}</code></Link></td>
                    <td>{a.name}</td>
                    <td>{TYPE_LABELS[a.type].single}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel">
        <h2>Bouwopdracht – de hele game in één keer</h2>
        <pre className="prompt">{buildPrompt}</pre>
      </div>
    </div>
  );
}
