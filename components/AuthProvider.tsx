"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import type { Role } from "@/lib/types";

type AuthState = { session: Session | null; role: Role | null; signOut: () => Promise<void> };
const AuthContext = createContext<AuthState>({ session: null, role: null, signOut: async () => {} });
export const useAuth = () => useContext(AuthContext);

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = getSupabase();
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !session) {
      setRole(null);
      return;
    }
    setLoading(true);
    supabase.rpc("claim_membership").then(({ data }) => {
      setRole((data as Role | null) ?? null);
      setLoading(false);
    });
  }, [supabase, session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = async () => {
    await supabase?.auth.signOut();
    setRole(null);
  };

  if (!supabase) {
    return <Centered title="Nog niet gekoppeld">De Supabase-sleutels ontbreken in Vercel. Zet NEXT_PUBLIC_SUPABASE_URL en NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en deploy opnieuw.</Centered>;
  }
  if (loading) return <Centered title="Laden…" />;
  if (!session) return <Login />;
  if (!role) {
    return (
      <Centered title="Nog geen toegang">
        Je bent ingelogd als <strong>{session.user.email}</strong>, maar je hebt nog geen uitnodiging voor deze vault. Vraag de eigenaar om je uit te nodigen en log daarna opnieuw in.
        <div style={{ marginTop: 16 }}>
          <button type="button" className="btn" onClick={signOut}>Uitloggen</button>
        </div>
      </Centered>
    );
  }
  return <AuthContext.Provider value={{ session, role, signOut }}>{children}</AuthContext.Provider>;
}

function Centered({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div style={{ minHeight: "70vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div className="panel" style={{ maxWidth: 440, width: "100%" }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>{title}</h1>
        {children && <div className="muted" style={{ lineHeight: 1.6 }}>{children}</div>}
      </div>
    </div>
  );
}

function Login() {
  const supabase = getSupabase();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setState("sending");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) {
      setError(error.message);
      setState("error");
    } else setState("sent");
  };

  return (
    <Centered title="Inloggen bij Asset Vault">
      {state === "sent" ? (
        <p>Check je mail: we hebben een inloglink gestuurd naar <strong>{email}</strong>. Klik op de link in dezelfde browser.</p>
      ) : (
        <form onSubmit={send} style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
          <label htmlFor="email" style={{ fontWeight: 600, color: "var(--ink-2)" }}>E-mailadres</label>
          <input id="email" type="email" required className="search" style={{ maxWidth: "none" }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="naam@voorbeeld.nl" />
          <button type="submit" className="btn primary" disabled={state === "sending"}>
            {state === "sending" ? "Versturen…" : "Stuur inloglink"}
          </button>
          {state === "error" && <p style={{ color: "#b91c1c", margin: 0 }}>Er ging iets mis: {error}</p>}
        </form>
      )}
    </Centered>
  );
}
