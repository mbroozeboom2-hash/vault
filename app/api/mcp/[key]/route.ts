import { handleMcp, notAllowed } from "@/lib/server/mcp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return handleMcp(req, key);
}

export const GET = notAllowed;
export const DELETE = notAllowed;
