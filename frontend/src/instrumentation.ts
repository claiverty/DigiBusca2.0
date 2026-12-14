export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { iniciarFilaRespostas } = await import("@/backend/application/aiAgent");
  iniciarFilaRespostas();
  if (process.env.DIGIBUSCA_FILA_PROSPECCAO === "1") {
    const { iniciarFilaProspeccao } = await import("@/backend/application/prospectingQueue");
    iniciarFilaProspeccao();
  }
}
