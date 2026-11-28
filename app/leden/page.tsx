"use client";

import { useCallback, useEffect, useState } from "react";
import AgentKeys from "@/components/AgentKeys";
import { useAuth } from "@/components/AuthProvider";
import { getSupabase } from "@/lib/supabase";
import { ROLE_LABELS, canManage, type Role } from "@/lib/types";

type Member = { user_id: string; email: string | null; role: Role; game_scope: string[] };
type Invite = { email: string; role: Role; game_scope: string[] };
type Game = { id: string; name: string };

const ROLE_TEXT: Record<Role, string> = {
  viewer: "Zoeken, foto's en meshes bekijken, codes kopiëren.",
  contributor: "Plus: assets toevoegen, nieuwe versies opslaan.",
  admin: "Plus: verwijderen, leden uitnodigen en rechten wijzigen.",
  owner: "Alles, ook eigenaars aanwijzen.",
};

export default function MembersPage() {
  const { session, role } = useAuth();
  const manage = canManage(role);
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState<Role>("contributor");
  const [scope, setScope] = useState<string>("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const [{ data: m }, { data: i }, { data: g }] = await Promise.all([
      supabase.from("members").select("user_id,email,role,game_scope").order("created_at"),
      manage ? supabase.from("invites").select("email,role,game_scope").order("created_at") : Promise.resolve({ data: [] }),
      supabase.from("games").select("id,name").order("name"),
    ]);
    setMembers((m ?? []) as Member[]);
    setInvites((i ?? []) as Invite[]);
    setGames((g ?? []) as Game[]);
  }, [manage]);

  useEffect(() => { load(); }, [load]);

  const roleOptions: Role[] = role === "owner" ? ["viewer", "contributor", "admin", "owner"] : ["viewer", "contributor", "admin"];
  const gameName = (id: string) => games.find((g) => g.id === id)?.name ?? id;
  const scopeText = (s: string[]) => (s.length === 0 ? "Alle games" : s.map(gameName).join(", "));

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.from("invites").upsert({
      email: email.trim().toLowerCase(),
      role: newRole,
      game_scope: scope ? [scope] : [],
      invited_by: session?.user.id,
    });
    setMsg(error ? `Uitnodigen mislukt: ${error.message}` : `Uitgenodigd. ${email} kan nu inloggen op deze site met dat e-mailadres.`);
    if (!error) { setEmail(""); load(); }
  };

  const changeRole = async (m: Member, r: Role) => {
    const { error } = await getSupabase()!.from("members").update({ role: r }).eq("user_id", m.user_id);
    setMsg(error ? `Wijzigen mislukt: ${error.message}` : "Rol gewijzigd.");
    load();
  };

  const revoke = async (m: Member) => {
    if (!window.confirm(`Toegang intrekken voor ${m.email ?? "dit lid"}?`)) return;
    const { error } = await getSupabase()!.from("members").delete().eq("user_id", m.user_id);
    setMsg(error ? `Intrekken mislukt: ${error.message}` : "Toegang ingetrokken.");
    load();
  };

  const cancelInvite = async (i: Invite) => {
    await getSupabase()!.from("invites").delete().eq("email", i.email);
    load();
  };

  return (
    <div className="wrap narrow" style={{ flexDirection: "column" }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 24 }}>Leden &amp; rechten</h1>
        <p className="muted" style={{ margin: "4px 0 0" }}>
          Jouw rol: <strong>{role ? ROLE_LABELS[role] : "–"}</strong>. {manage ? "Je kunt leden uitnodigen en rechten wijzigen." : "Alleen beheerders kunnen leden beheren."}
        </p>
      </div>

      {msg && <div className="notice">{msg}</div>}

      {manage && (
        <form onSubmit={invite} className="panel" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "2 1 240px" }}>
            <label htmlFor="inv-mail" style={{ fontWeight: 600, fontSize: 13 }}>E-mailadres</label>
            <input id="inv-mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="naam@voorbeeld.nl" className="search" style={{ maxWidth: "none" }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 160px" }}>
            <label htmlFor="inv-role" style={{ fontWeight: 600, fontSize: 13 }}>Rol</label>
            <select id="inv-role" value={newRole} onChange={(e) => setNewRole(e.target.value as Role)} className="search" style={{ maxWidth: "none" }}>
              {roleOptions.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 200px" }}>
            <label htmlFor="inv-scope" style={{ fontWeight: 600, fontSize: 13 }}>Toegang tot</label>
            <select id="inv-scope" value={scope} onChange={(e) => setScope(e.target.value)} className="search" style={{ maxWidth: "none" }}>
              <option value="">Alle games</option>
              {games.map((g) => <option key={g.id} value={g.id}>Alleen {g.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn primary">Uitnodigen</button>
        </form>
      )}

      <div className="panel" style={{ padding: 0 }}>
        <div className="table-box">
          <table style={{ minWidth: 640 }}>
            <thead><tr><th style={{ paddingLeft: 16 }}>Lid</th><th>Rol</th><th>Toegang tot</th><th><span className="sr">Acties</span></th></tr></thead>
            <tbody>
              {members.map((m) => {
                const self = m.user_id === session?.user.id;
                const locked = self || !manage || (m.role === "owner" && role !== "owner");
                return (
                  <tr key={m.user_id}>
                    <td style={{ paddingLeft: 16 }}>{m.email ?? "Onbekend"}{self && <span className="muted"> (jij)</span>}</td>
                    <td>
                      {locked ? ROLE_LABELS[m.role] : (
                        <>
                          <label htmlFor={`r-${m.user_id}`} className="sr">Rol</label>
                          <select id={`r-${m.user_id}`} value={m.role} onChange={(e) => changeRole(m, e.target.value as Role)} className="search" style={{ height: 36, maxWidth: 180 }}>
                            {roleOptions.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                          </select>
                        </>
                      )}
                    </td>
                    <td>{scopeText(m.game_scope)}</td>
                    <td style={{ textAlign: "right", paddingRight: 16 }}>
                      {!locked && <button type="button" className="btn small danger" onClick={() => revoke(m)}>Toegang intrekken</button>}
                    </td>
                  </tr>
                );
              })}
              {invites.map((i) => (
                <tr key={i.email}>
                  <td style={{ paddingLeft: 16 }}>{i.email} <span className="muted">(uitgenodigd)</span></td>
                  <td>{ROLE_LABELS[i.role]}</td>
                  <td>{scopeText(i.game_scope)}</td>
                  <td style={{ textAlign: "right", paddingRight: 16 }}>
                    <button type="button" className="btn small" onClick={() => cancelInvite(i)}>Annuleren</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {manage && <AgentKeys userId={session?.user.id} />}

      <section className="grid">
        {(Object.keys(ROLE_TEXT) as Role[]).map((r) => (
          <div key={r} className="panel">
            <h2>{ROLE_LABELS[r]}</h2>
            <p className="muted" style={{ margin: 0 }}>{ROLE_TEXT[r]}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
