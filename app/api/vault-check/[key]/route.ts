import { createHash } from "crypto";
import { getAdmin } from "@/lib/server/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Diagnose: open /api/vault-check/<sleutel> in de browser om te zien wat er mist.
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const result: Record<string, string> = {};
  result.supabase_url = process.env.NEXT_PUBLIC_SUPABASE_URL ? "ok" : "ONTBREEKT in Vercel";
  result.secret_key = process.env.SUPABASE_SECRET_KEY ? "ok" : "ONTBREEKT in Vercel (SUPABASE_SECRET_KEY), daarna Redeploy";
  if (!process.env.SUPABASE_SECRET_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) return Response.json(result);
  try {
    const db = getAdmin();
    const { error: tErr } = await db.from("agent_keys").select("id").limit(1);
    result.agent_keys_table = tErr ? `FOUT: ${tErr.message} (draai supabase/003_agents.sql)` : "ok";
    if (!tErr) {
      const hash = createHash("sha256").update(key).digest("hex");
      const { data } = await db.from("agent_keys").select("name,revoked_at").eq("key_hash", hash).maybeSingle();
      result.key = !data ? "ONBEKEND: maak een nieuwe sleutel op de ledenpagina" : data.revoked_at ? "INGETROKKEN" : `ok (${data.name})`;
    }
  } catch (e) {
    result.database = `FOUT: ${(e as Error).message}`;
  }
  return Response.json(result);
}
