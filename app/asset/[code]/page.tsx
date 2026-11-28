import Link from "next/link";
import { notFound } from "next/navigation";
import ClaudeTask from "@/components/ClaudeTask";
import CopyButton from "@/components/CopyButton";
import { ASSETS, CONCEPTS, TYPE_LABELS, getAsset } from "@/lib/data";

export function generateStaticParams() {
  return ASSETS.map((a) => ({ code: a.code }));
}

const VIEWS = ["Schuin", "Voorkant", "Zijkant", "Boven", "Detail", "In de game"];

export default async function AssetPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const asset = getAsset(code);
  if (!asset) notFound();
  const usedIn = CONCEPTS.filter((c) => c.assets.includes(asset.code));

  return (
    <div className="wrap">
      <section className="main">
        <nav aria-label="Kruimelpad" className="muted">
          <Link href="/" className="muted">Assets</Link> / {TYPE_LABELS[asset.type].plural} /{" "}
          <span style={{ color: "var(--ink)" }}>{asset.name}</span>
        </nav>

        <div className="card">
          <div className="photo">Foto&apos;s komen hier zodra Claude ze opslaat ({asset.photos} gepland)</div>
          <div className="thumbs" style={{ padding: 12 }}>
            {VIEWS.slice(0, Math.max(asset.photos, 1)).map((v, i) => (
              <button key={v} type="button" className={i === 0 ? "on" : undefined}>{v}</button>
            ))}
          </div>
        </div>

        <div className="panel">
          <h2>Meshes ({asset.meshes.length})</h2>
          {asset.meshes.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Dit asset is opgebouwd uit parts en heeft geen eigen meshes.</p>
          ) : (
            <div className="table-box">
              <table style={{ minWidth: 560 }}>
                <thead>
                  <tr><th>Naam</th><th>MeshId</th><th>Driehoeken</th><th>Bestand</th></tr>
                </thead>
                <tbody>
                  {asset.meshes.map((m) => (
                    <tr key={m.name}>
                      <td>{m.name}</td>
                      <td><code>{m.meshId ?? "nog niet opgeslagen"}</code></td>
                      <td>{m.triangles ?? "–"}</td>
                      <td className="muted">.obj / .fbx volgt</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <ClaudeTask code={asset.code} version={asset.version} />
      </section>

      <aside className="side" style={{ maxWidth: 440, flexBasis: 340 }}>
        <div className="panel">
          <span className="badge" style={{ alignSelf: "flex-start" }}>{TYPE_LABELS[asset.type].single}</span>
          <h1 style={{ margin: 0, fontSize: 24 }}>{asset.name}</h1>
          <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid var(--line)", borderRadius: 8, padding: "6px 6px 6px 12px" }}>
            <code style={{ flex: 1, fontSize: 15 }}>{asset.code}</code>
            <CopyButton text={asset.code} />
          </div>
          <dl className="meta">
            <dt>Game</dt><dd>{asset.game}</dd>
            <dt>Versie</dt><dd>v{asset.version}</dd>
            <dt>Opslag</dt><dd>{asset.storage.join(" · ")}</dd>
            <dt>Tags</dt><dd>{asset.tags.join(", ")}</dd>
          </dl>
        </div>
        {usedIn.length > 0 && (
          <div className="panel">
            <h2>Gebruikt in</h2>
            {usedIn.map((c) => (
              <Link key={c.code} href={`/concepten/${c.code}`}>{c.code} · {c.name}</Link>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
