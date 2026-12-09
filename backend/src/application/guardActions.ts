
import type { Resultado } from "@/backend/application/result";
import { lerPrecos, PRECOS_PADRAO, salvarPrecos, type Precos } from "@/backend/application/costs";
import { exigirUsuario } from "@/backend/config/session";
import { salvarTrava, type IdTrava, type Travas } from "@/backend/application/guards";

const IDS: IdTrava[] = ["pausa", "modoTeste", "limiteDia", "prospeccoesDia", "espacamento", "horario", "iaPorConversa", "iaPorDia", "iaAtraso", "teto"];

export async function ligarTrava(id: IdTrava, ligado: boolean) {
  await exigirUsuario();
  if (!IDS.includes(id)) throw new Error("Trava desconhecida.");
  await salvarTrava(id, { ligado } as Partial<Travas[typeof id]>);
}

/** Salva só os valores de uma trava (o interruptor fica como está). */
export async function ajustarTrava(id: IdTrava, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  if (!IDS.includes(id)) return { ok: false, mensagem: "Trava desconhecida." };
  const n = (k: string) => Number(String(f.get(k) ?? "").replace(",", "."));
  const dados: Record<string, unknown> = {};
  if (id === "modoTeste") dados.numeros = String(f.get("numeros") ?? "").split(/[\s,;]+/).filter(Boolean);
  if (id === "limiteDia" || id === "prospeccoesDia" || id === "iaPorConversa" || id === "iaPorDia") dados.valor = n("valor");
  if (id === "espacamento" || id === "iaAtraso") Object.assign(dados, { minSeg: n("minSeg"), maxSeg: n("maxSeg") });
  if (id === "horario") Object.assign(dados, { inicio: String(f.get("inicio")), fim: String(f.get("fim")), dias: f.getAll("dias").map(Number) });
  if (id === "teto") dados.reaisDia = n("reaisDia");
  await salvarTrava(id, dados as Partial<Travas[typeof id]>);
  return { ok: true, mensagem: "Salvo." };
}

export async function salvarPrecosAcao(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const atual = await lerPrecos();
  const num = (v: FormDataEntryValue | null) => {
    const x = Number(String(v ?? "").replace(",", "."));
    return Number.isFinite(x) && x >= 0 ? x : null;
  };
  const novo: Precos = { dolar: num(f.get("dolar")) ?? atual.dolar, ia: {}, transcricao: { ...atual.transcricao }, voz: { ...atual.voz } };
  const modelos = f.getAll("ia_modelo").map(String);
  const entradas = f.getAll("ia_entrada");
  const saidas = f.getAll("ia_saida");
  modelos.forEach((m, i) => {
    const e = num(entradas[i]);
    const s = num(saidas[i]);
    if (m.trim() && e !== null && s !== null) novo.ia[m.trim()] = { entrada: e, saida: s };
  });
  for (const [k] of Object.entries(atual.transcricao)) {
    const v = num(f.get(`tr_${k}`));
    if (v !== null) novo.transcricao[k] = v;
  }
  for (const [k] of Object.entries(atual.voz)) {
    const v = num(f.get(`vz_${k}`));
    if (v !== null) novo.voz[k] = v;
  }
  await salvarPrecos(novo);
  return { ok: true, mensagem: "Preços salvos. Valem para os próximos gastos." };
}

export async function restaurarPrecos() {
  await exigirUsuario();
  await salvarPrecos(PRECOS_PADRAO);
}
