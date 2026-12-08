
import { testarConexaoSupabase } from "@/backend/data/database";

export async function GET(): Promise<Response> {
  try {
    await testarConexaoSupabase();
  } catch {
    return Response.json(
      { status: "unavailable", service: "digibusca-nextjs", database: "unavailable" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
  return Response.json(
    { status: "ok", service: "digibusca-nextjs", database: "ok" },
    { headers: { "cache-control": "no-store" } },
  );
}
