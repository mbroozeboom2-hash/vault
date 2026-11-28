import "server-only";
import { INSTRUCTIONS, TOOLS, ToolError, authenticate, callTool } from "./vault";

// Minimale MCP-server (Streamable HTTP, JSON-antwoorden, zonder sessies).
const SUPPORTED = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handleOne(msg: Rpc, key: string | null) {
  const { id, method, params = {} } = msg;
  if (id === undefined) return null; // notificatie: geen antwoord nodig

  switch (method) {
    case "initialize": {
      const asked = String(params.protocolVersion ?? "");
      return ok(id, {
        protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "asset-vault", title: "Asset Vault", version: "1.0.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: TOOLS });
    case "tools/call": {
      const agent = await authenticate(key);
      if (!agent) return ok(id, { content: [{ type: "text", text: "Ongeldige of ingetrokken vault-sleutel. Maak een nieuwe op de ledenpagina." }], isError: true });
      const name = String(params.name ?? "");
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      try {
        const result = await callTool(agent, name, args);
        return ok(id, { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] });
      } catch (e) {
        const message = e instanceof ToolError ? e.message : `Onverwachte fout: ${(e as Error).message}`;
        return ok(id, { content: [{ type: "text", text: message }], isError: true });
      }
    }
    default:
      return fail(id, -32601, `Onbekende methode: ${method}`);
  }
}

export async function handleMcp(req: Request, key: string | null): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json(fail(null, -32700, "Ongeldige JSON"), { status: 400 });
  }
  // Sleutel bij het verbinden controleren, zodat een fout adres meteen opvalt
  const first = Array.isArray(body) ? body[0] : body;
  if ((first as Rpc)?.method === "initialize" && !(await authenticate(key))) {
    return Response.json(fail((first as Rpc).id, -32001, "Ongeldige of ingetrokken vault-sleutel."), { status: 401 });
  }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handleOne(m as Rpc, key)))).filter(Boolean);
    return out.length ? Response.json(out) : new Response(null, { status: 202 });
  }
  const res = await handleOne(body as Rpc, key);
  return res ? Response.json(res) : new Response(null, { status: 202 });
}

export const notAllowed = () => new Response("Gebruik POST.", { status: 405, headers: { Allow: "POST" } });
