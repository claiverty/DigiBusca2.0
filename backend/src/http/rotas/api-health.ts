
export async function GET(): Promise<Response> {
  return Response.json(
    { status: "ok", service: "digibusca-nextjs" },
    { headers: { "cache-control": "no-store" } },
  );
}
