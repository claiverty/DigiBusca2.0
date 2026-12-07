export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.DIGIBUSCA_FILA_PROSPECCAO !== "1") return;
  const { iniciarFilaProspeccao } = await import("@/backend/application/prospectingQueue");
  iniciarFilaProspeccao();
}
