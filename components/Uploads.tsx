"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase";

const VIEWS = ["schuin", "voor", "zij", "boven", "detail", "in-game"];
const MAX = 4 * 1024 * 1024;

export default function Uploads({ code, onDone }: { code: string; onDone: () => void }) {
  const [view, setView] = useState("schuin");
  const [meshName, setMeshName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const uploadPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX) { setMsg("Foto is groter dan 4 MB."); return; }
    const supabase = getSupabase()!;
    setBusy(true);
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const path = `${code}/${view}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("photos").upload(path, file, { contentType: file.type });
    if (error) { setMsg(`Uploaden mislukt: ${error.message}`); setBusy(false); return; }
    const { data: old } = await supabase.from("asset_photos").select("id,path").eq("code", code).eq("view", view);
    if (old?.length) {
      await supabase.storage.from("photos").remove(old.map((o) => o.path));
      await supabase.from("asset_photos").delete().in("id", old.map((o) => o.id));
    }
    const { error: e2 } = await supabase.from("asset_photos").insert({ code, view, path });
    setMsg(e2 ? `Opslaan mislukt: ${e2.message}` : `Foto (${view}) opgeslagen.`);
    setBusy(false);
    onDone();
  };

  const uploadMesh = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX) { setMsg("Meshbestand is groter dan 4 MB."); return; }
    const supabase = getSupabase()!;
    setBusy(true);
    const name = meshName.trim() || file.name.replace(/\.[^.]+$/, "");
    const path = `${code}/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
    const { error } = await supabase.storage.from("meshes").upload(path, file, { contentType: "application/octet-stream" });
    if (error) { setMsg(`Uploaden mislukt: ${error.message}`); setBusy(false); return; }
    const { error: e2 } = await supabase.from("asset_meshes").insert({ code, name, file_path: path });
    setMsg(e2 ? `Opslaan mislukt: ${e2.message}` : `Mesh "${name}" opgeslagen.`);
    setMeshName("");
    setBusy(false);
    onDone();
  };

  return (
    <div className="panel">
      <h2>Foto&apos;s en meshes uploaden</h2>
      {msg && <div className="notice">{msg}</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="view" style={{ fontWeight: 600, fontSize: 13 }}>Hoek</label>
          <select id="view" value={view} onChange={(e) => setView(e.target.value)} className="search" style={{ width: 160 }}>
            {VIEWS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <label className="btn" style={{ display: "inline-flex", alignItems: "center" }}>
          {busy ? "Bezig…" : "Foto kiezen"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr" disabled={busy} onChange={(e) => uploadPhoto(e.target.files?.[0])} />
        </label>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="mesh-name" style={{ fontWeight: 600, fontSize: 13 }}>Meshnaam (optioneel)</label>
          <input id="mesh-name" value={meshName} onChange={(e) => setMeshName(e.target.value)} className="search" style={{ width: 220 }} placeholder="Boog_Buitenring" />
        </div>
        <label className="btn" style={{ display: "inline-flex", alignItems: "center" }}>
          {busy ? "Bezig…" : "Meshbestand kiezen (.obj, .fbx)"}
          <input type="file" accept=".obj,.fbx,.glb,.gltf" className="sr" disabled={busy} onChange={(e) => uploadMesh(e.target.files?.[0])} />
        </label>
      </div>
    </div>
  );
}
