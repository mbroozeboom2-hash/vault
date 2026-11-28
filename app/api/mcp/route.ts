import { handleMcp, notAllowed } from "@/lib/server/mcp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Zelfde server, maar met de sleutel in de header: Authorization: Bearer vlt_...
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null;
  return handleMcp(req, key);
}

export const GET = notAllowed;
export const DELETE = notAllowed;
