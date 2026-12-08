import { createHash, timingSafeEqual } from "node:crypto";

/** Só libera a criação da primeira conta com um segredo forte em produção. */
export function tokenInstalacaoValido(
  informado: unknown,
  configurado = process.env.APP_SETUP_TOKEN,
  producao = process.env.NODE_ENV === "production",
): boolean {
  const esperado = configurado?.trim() ?? "";
  if (!esperado) return !producao;
  if (esperado.length < 32 || esperado.length > 512 || typeof informado !== "string" || informado.length > 512) return false;

  const recebidoHash = createHash("sha256").update(informado.trim()).digest();
  const esperadoHash = createHash("sha256").update(esperado).digest();
  return timingSafeEqual(recebidoHash, esperadoHash);
}
