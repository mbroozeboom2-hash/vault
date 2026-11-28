"use client";

import { useCallback, useEffect, useState } from "react";
import CopyButton from "./CopyButton";
import { getSupabase } from "@/lib/supabase";
import { ROLE_LABELS, type Role } from "@/lib/types";

type Key = { id: string; name: string; key_hint: string; role: Role; created_at: string; last_used_at: string | null; revoked_at: string | null };

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `vlt_${b64}`;
}

export default function AgentKeys({ userId }: { userId: string | undefined }) {
  const [keys, setKeys] = useState<Key[]>([]);
  const [name, setName] = useState("Claude");
  const [role, setRole] = useState<Role>("contributor");
  const [fresh, setFresh] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await getSupabase()!.from("agent_keys").select("id,name,key_hint,role,created_at,last_used_at,revoked_at").order("created_at", { ascending: false });
    if (error) setError(error.message);
    setKeys((data ?? []) as Key[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const key = newKey();
    const { error } = await getSupabase()!.from("agent_keys").insert({
      name: name.trim() || "Claude",
      key_hash: await sha256(key),
      key_hint: key.slice(-4),
      role,
      created_by: userId,
    });
    if (error) { setError(error.message); return; }
    setFresh(key);
    load();
  };

  const revoke = async (k: Key) => {
    if (!window.confirm(`Sleutel "${k.name}" intrekken? Agents met deze sleutel kunnen dan niets meer.`)) return;
    await getSupabase()!.from("agent_keys").update({ revoked_at: new Date().toISOString() }).eq("id", k.id);
    load();
  };

  const url = fresh ? `${window.location.origin}/api/mcp/${fresh}` : "";

  return (
    <div className="panel">
      <h2>Claude-agents</h2>
      <p className="muted" style={{ margin: 0 }}>
        Maak een sleutel per agent of chat-omgeving. Het connector-adres zie je maar één keer: kopieer het meteen. Behandel het als een wachtwoord.
      </p>
      {error && <div className="notice">{error}</div>}

      {fresh && (
        <div className="notice" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <strong>Connector-adres (alleen nu zichtbaar)</strong>
          <code style={{ wordBreak: "break-all" }}>{url}</code>
          <div style={{ display: "flex", gap: 8 }}>
            <CopyButton text={url} label="Kopieer adres" className="btn small primary" />
            <button type="button" className="btn small" onClick={() => setFresh(null)}>Klaar</button>
          </div>
        </div>
      )}

      <form onSubmit={create} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "2 1 220px" }}>
          <label htmlFor="key-name" style={{ fontWeight: 600, fontSize: 13 }}>Naam</label>
          <input id="key-name" value={name} onChange={(e) => setName(e.target.value)} className="search" style={{ maxWidth: "none" }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 160px" }}>
          <label htmlFor="key-role" style={{ fontWeight: 600, fontSize: 13 }}>Rechten</label>
          <select id="key-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className="search" style={{ maxWidth: "none" }}>
            <option value="viewer">{ROLE_LABELS.viewer} (alleen lezen)</option>
            <option value="contributor">{ROLE_LABELS.contributor}</option>
            <option value="admin">{ROLE_LABELS.admin}</option>
          </select>
        </div>
        <button type="submit" className="btn primary">Sleutel maken</button>
      </form>

      {keys.length > 0 && (
        <div className="table-box">
          <table style={{ minWidth: 560 }}>
            <thead><tr><th>Naam</th><th>Rechten</th><th>Laatst gebruikt</th><th><span className="sr">Acties</span></th></tr></thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id} style={k.revoked_at ? { opacity: 0.5 } : undefined}>
                  <td>{k.name} <span className="muted">…{k.key_hint}</span></td>
                  <td>{ROLE_LABELS[k.role]}</td>
                  <td className="muted">{k.revoked_at ? "Ingetrokken" : k.last_used_at ? new Date(k.last_used_at).toLocaleString("nl-NL") : "Nog niet"}</td>
                  <td style={{ textAlign: "right" }}>
                    {!k.revoked_at && <button type="button" className="btn small danger" onClick={() => revoke(k)}>Intrekken</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
