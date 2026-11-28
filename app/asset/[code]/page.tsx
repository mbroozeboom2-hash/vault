"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import ClaudeTask from "@/components/ClaudeTask";
import Uploads from "@/components/Uploads";
import CopyButton from "@/components/CopyButton";
import { getSupabase } from "@/lib/supabase";
import { TYPE_LABELS, canEdit, canManage, type AssetRow } from "@/lib/types";

type Photo = { view: string; url: string };
type Mesh = { name: string; mesh_id: number | null; triangles: number | null; url: string | null };
type Version = { version: number; note: string | null; created_at: string };
type ConceptLink = { concepts: { code: string; name: string } | null };

export default function AssetPage() {
  const { code } = useParams<{ code: string }>();
  const [asset, setAsset] = useState<AssetRow | null | undefined>(undefined);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [current, setCurrent] = useState(0);
  const [meshes, setMeshes] = useState<Mesh[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [usedIn, setUsedIn] = useState<{ code: string; name: string }[]>([]);
  const [reload, setReload] = useState(0);
  const [siblings, setSiblings] = useState<{ code: string; name: string; url: string | null }[]>([]);
  const router = useRouter();
  const { role } = useAuth();

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !code) return;
    (async () => {
      const c = decodeURIComponent(code).toUpperCase();
      const { data } = await supabase.from("assets").select("*, games(name)").eq("code", c).maybeSingle();
      setAsset((data as AssetRow | null) ?? null);
      if (!data) return;

      const setTag = ((data as AssetRow).tags ?? []).find((t) => t.startsWith("set:"));
      if (setTag) {
        const { data: sib } = await supabase.from("assets").select("code,name,asset_photos(path)").contains("tags", [setTag]).neq("code", c).order("code");
        const rows = (sib ?? []) as { code: string; name: string; asset_photos: { path: string }[] }[];
        const paths = rows.map((r) => r.asset_photos[0]?.path).filter((p): p is string => !!p);
        const urls: Record<string, string> = {};
        if (paths.length) {
          const { data: signed } = await supabase.storage.from("photos").createSignedUrls(paths, 3600);
          signed?.forEach((x) => { if (x.path && x.signedUrl) urls[x.path] = x.signedUrl; });
        }
        setSiblings(rows.map((r) => ({ code: r.code, name: r.name, url: r.asset_photos[0] ? urls[r.asset_photos[0].path] ?? null : null })));
      } else setSiblings([]);

      const [{ data: ph }, { data: me }, { data: ve }, { data: co }] = await Promise.all([
        supabase.from("asset_photos").select("view,path").eq("code", c).order("id"),
        supabase.from("asset_meshes").select("name,mesh_id,triangles,file_path").eq("code", c).order("id"),
        supabase.from("asset_versions").select("version,note,created_at").eq("code", c).order("version", { ascending: false }),
        supabase.from("concept_assets").select("concepts(code,name)").eq("asset_code", c),
      ]);

      const photoRows = (ph ?? []) as { view: string; path: string }[];
      if (photoRows.length) {
        const { data: signed } = await supabase.storage.from("photos").createSignedUrls(photoRows.map((p) => p.path), 3600);
        setPhotos(photoRows.map((p, i) => ({ view: p.view, url: signed?.[i]?.signedUrl ?? "" })).filter((p) => p.url));
      } else setPhotos([]);

      const meshRows = (me ?? []) as { name: string; mesh_id: number | null; triangles: number | null; file_path: string | null }[];
      const withFiles = meshRows.filter((m) => m.file_path).map((m) => m.file_path as string);
      const meshUrls: Record<string, string> = {};
      if (withFiles.length) {
        const { data: signed } = await supabase.storage.from("meshes").createSignedUrls(withFiles, 3600);
        signed?.forEach((s) => { if (s.path && s.signedUrl) meshUrls[s.path] = s.signedUrl; });
      }
      setMeshes(meshRows.map((m) => ({ name: m.name, mesh_id: m.mesh_id, triangles: m.triangles, url: m.file_path ? meshUrls[m.file_path] ?? null : null })));
      setVersions((ve ?? []) as Version[]);
      setUsedIn(((co ?? []) as unknown as ConceptLink[]).map((x) => x.concepts).filter((x): x is { code: string; name: string } => !!x));
    })();
  }, [code, reload]);

  if (asset === undefined) return <div className="wrap"><div className="empty" style={{ width: "100%" }}>Laden…</div></div>;
  if (asset === null) {
    return (
      <div className="wrap">
        <div className="empty" style={{ width: "100%" }}>
          Geen asset gevonden met code {decodeURIComponent(code)}. <Link href="/">Terug naar de bibliotheek</Link>
        </div>
      </div>
    );
  }

  const photo = photos[current];

  return (
    <div className="wrap">
      <section className="main">
        <nav aria-label="Kruimelpad" className="muted">
          <Link href="/" className="muted">Assets</Link> / {TYPE_LABELS[asset.type].plural} /{" "}
          <span style={{ color: "var(--ink)" }}>{asset.name}</span>
        </nav>

        <div className="card">
          <div className="photo" style={{ position: "relative" }}>
            {photo ? (
              <a href={photo.url} target="_blank" rel="noreferrer" style={{ position: "absolute", inset: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.url} alt={`${asset.name} – ${photo.view}`} style={{ width: "100%", height: "100%", objectFit: "contain", background: "#e9ecf1" }} />
              </a>
            ) : (
              "Nog geen foto's. Claude maakt ze bij het opslaan in Studio."
            )}
          </div>
          {photos.length > 1 && (
            <div className="thumbs" style={{ padding: 12 }}>
              {photos.map((p, i) => (
                <button key={p.url} type="button" className={i === current ? "on" : undefined} onClick={() => setCurrent(i)} style={{ padding: 0, overflow: "hidden" }} aria-label={p.view}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="panel">
          <h2>Meshes ({meshes.length})</h2>
          {meshes.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Geen meshes opgeslagen voor dit asset.</p>
          ) : (
            <div className="table-box">
              <table style={{ minWidth: 520 }}>
                <thead><tr><th>Naam</th><th>MeshId</th><th>Driehoeken</th><th>Bestand</th></tr></thead>
                <tbody>
                  {meshes.map((m) => (
                    <tr key={m.name}>
                      <td>{m.name}</td>
                      <td>{m.mesh_id ? <code>{m.mesh_id}</code> : <span className="muted">–</span>}</td>
                      <td>{m.triangles ?? "–"}</td>
                      <td>{m.url ? <a href={m.url}>Downloaden</a> : <span className="muted">–</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {asset.build_script && (
          <details className="panel">
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>Bouwscript (Luau)</summary>
            <pre className="prompt" style={{ maxHeight: 420, overflow: "auto" }}>{asset.build_script}</pre>
            <div><CopyButton text={asset.build_script} label="Kopieer bouwscript" /></div>
          </details>
        )}

        {canEdit(role) && <Uploads code={asset.code} onDone={() => setReload((r) => r + 1)} />}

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
            <dt>Game</dt><dd>{asset.games?.name ?? "Algemeen"}</dd>
            <dt>Versie</dt><dd>v{asset.version}</dd>
            <dt>Status</dt><dd>{asset.status}</dd>
            {asset.size_studs && (<><dt>Formaat</dt><dd>{asset.size_studs} studs</dd></>)}
            {asset.part_count !== null && (<><dt>Onderdelen</dt><dd>{asset.part_count} parts</dd></>)}
            {asset.roblox_asset_id && (<><dt>Roblox-ID</dt><dd><code>{asset.roblox_asset_id}</code></dd></>)}
            {asset.tags.filter((t) => !t.startsWith("set:")).length > 0 && (<><dt>Tags</dt><dd>{asset.tags.filter((t) => !t.startsWith("set:")).join(", ")}</dd></>)}
          </dl>
        </div>

        {versions.length > 0 && (
          <div className="panel">
            <h2>Versies</h2>
            {versions.map((v) => (
              <div key={v.version} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span><strong>v{v.version}</strong>{v.note ? ` · ${v.note}` : ""}</span>
                <span className="muted">{new Date(v.created_at).toLocaleDateString("nl-NL")}</span>
              </div>
            ))}
          </div>
        )}

        {siblings.length > 0 && (
          <div className="panel">
            <h2>Ook in de set &quot;{asset.tags.find((t) => t.startsWith("set:"))?.slice(4)}&quot;</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
              {siblings.map((s) => (
                <Link key={s.code} href={`/asset/${s.code}`} title={s.name} style={{ display: "flex", flexDirection: "column", gap: 4, color: "var(--ink)", fontSize: 12 }}>
                  <span style={{ aspectRatio: "1", background: "var(--thumb)", borderRadius: 6, overflow: "hidden", display: "block" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {s.url && <img src={s.url} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />}
                  </span>
                  <code>{s.code}</code>
                </Link>
              ))}
            </div>
          </div>
        )}

        {canManage(role) && (
          <div className="panel">
            <h2>Beheer</h2>
            <button type="button" className="btn danger" onClick={async () => {
              if (!window.confirm(`${asset.code} (${asset.name}) definitief verwijderen uit de vault? Het Roblox-model zelf blijft bestaan.`)) return;
              const supabase = getSupabase()!;
              const { data: ph } = await supabase.from("asset_photos").select("path").eq("code", asset.code);
              if (ph?.length) await supabase.storage.from("photos").remove(ph.map((p) => p.path));
              const { error } = await supabase.from("assets").delete().eq("code", asset.code);
              if (error) window.alert(`Verwijderen mislukt: ${error.message}`);
              else router.push("/");
            }}>Asset verwijderen</button>
          </div>
        )}

        {usedIn.length > 0 && (
          <div className="panel">
            <h2>Gebruikt in</h2>
            {usedIn.map((c) => <Link key={c.code} href={`/concepten/${c.code}`}>{c.code} · {c.name}</Link>)}
          </div>
        )}
      </aside>
    </div>
  );
}
