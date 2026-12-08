
import type { Resultado } from "@/backend/application/result";
import { GRUPOS, provedor, type GrupoId } from "@/backend/domain/connections";
import { apagarIntegracao, ativo, definirAtivo, integracao, marcarPasso, salvarIntegracao, type Valores } from "@/backend/config/app";
import { exigirUsuario } from "@/backend/config/session";
import { testarIntegracao } from "@/backend/application/connectionTests";

function validar(g: string, p: string): asserts g is GrupoId {
  if (!GRUPOS.some((x) => x.id === g) || !provedor(g as GrupoId, p)) throw new Error("Integração desconhecida.");
}

export async function salvarConexao(g: string, p: string, _: Resultado, f: FormData): Promise<Resultado> {
  const u = await exigirUsuario();
  validar(g, p);
  const def = provedor(g, p)!;
  const valores: Valores = {};
  for (const c of def.campos) valores[c.id] = c.tipo === "booleano" ? f.get(c.id) === "on" : String(f.get(c.id) ?? "");
  const faltando = def.campos.filter((c) => !c.opcional && !c.secreto && c.tipo !== "booleano" && !String(valores[c.id]).trim());
  if (faltando.length) return { ok: false, mensagem: `Falta preencher: ${faltando.map((c) => c.rotulo).join(", ")}.` };
  const ativoAnterior = await ativo(g);
  const valoresAnteriores = await integracao(g, p);
  if (g === "whatsapp" && p === "meta" && !String(valores.appSecret ?? "").trim() && !valoresAnteriores?.appSecret) {
    return { ok: false, mensagem: "Informe o App secret da Meta para validar a assinatura do webhook." };
  }
  await salvarIntegracao(g, p, valores);
  const teste = await testarIntegracao(g, p, u.email);
  if (!teste.ok) {
    if (valoresAnteriores) await salvarIntegracao(g, p, valoresAnteriores);
    else await apagarIntegracao(g, p);
    await definirAtivo(g, ativoAnterior?.id === p ? null : (ativoAnterior?.id ?? null));
    return { ok: false, mensagem: `Não foi ligada. ${teste.mensagem}` };
  }
  await definirAtivo(g, p);
  await marcarPasso(g);
  const proximo = f.get("proximo");
  return { ok: true, mensagem: `Salvo e ligado. ${teste.mensagem}`, ir: typeof proximo === "string" && proximo ? proximo : undefined };
}

export async function testarConexao(g: string, p: string): Promise<Resultado> {
  const u = await exigirUsuario();
  validar(g, p);
  return testarIntegracao(g, p, u.email);
}

export async function ativarConexao(g: string, p: string) {
  await exigirUsuario();
  validar(g, p);
  await definirAtivo(g, p);
}

export async function removerConexao(g: string, p: string) {
  await exigirUsuario();
  validar(g, p);
  await apagarIntegracao(g, p);
}
