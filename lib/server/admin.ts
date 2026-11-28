import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let admin: SupabaseClient | null = null;

// Server-client met de geheime sleutel. Omzeilt de databaserechten,
// dus elke actie wordt eerst in lib/server/vault.ts gecontroleerd.
export function getAdmin(): SupabaseClient {
  if (admin) return admin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("SUPABASE_SECRET_KEY of NEXT_PUBLIC_SUPABASE_URL ontbreekt in Vercel.");
  admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}
