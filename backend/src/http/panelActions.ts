import type { NextApiRequest, NextApiResponse } from "next";

import * as acesso from "@/backend/application/accessActions";
import * as conexoes from "@/backend/application/connectionActions";
import * as conversas from "@/backend/application/conversationActions";
import * as material from "@/backend/application/materialActions";
import * as operacao from "@/backend/application/operationActions";
import * as pagar from "@/backend/application/paymentActions";
import * as travas from "@/backend/application/guardActions";
import { exigirUsuario, LoginNecessario } from "@/backend/config/session";
import { withRequestContext } from "@/backend/config/requestContext";
import { RedirecionarPagina } from "@/backend/application/redirects";

const LIMITE_CORPO = 25 * 1024 * 1024;
const PUBLICAS = new Set(["instalar", "entrar", "entrarComGoogle", "pedirNovaSenha", "redefinirSenha", "gerarPixMp", "sair"]);

type Acao = (...argumentos: any[]) => unknown;

const permitidas: Record<string, Acao> = {
  instalar: acesso.instalar,
  entrar: acesso.entrar,
  entrarComGoogle: acesso.entrarComGoogle,
  pedirNovaSenha: acesso.pedirNovaSenha,
  redefinirSenha: acesso.redefinirSenha,
  sair: acesso.sair,
  salvarConexao: conexoes.salvarConexao,
  testarConexao: conexoes.testarConexao,
  ativarConexao: conexoes.ativarConexao,
  removerConexao: conexoes.removerConexao,
  sugerirComIa: conversas.sugerirComIa,
  decidirRascunho: conversas.decidirRascunho,
  transcreverDeNovo: conversas.transcreverDeNovo,
  ouvirPrevia: conversas.ouvirPrevia,
  salvarIa: conversas.salvarIa,
  enviarNaAvulsa: conversas.enviarNaAvulsa,
  virarNegocio: conversas.virarNegocio,
  apagarAvulsa: conversas.apagarAvulsa,
  enviarGravacao: conversas.enviarGravacao,
  iaEscreveEManda: conversas.iaEscreveEManda,
  clonarMinhaVoz: conversas.clonarMinhaVoz,
  criarModelo: material.criarModelo,
  salvarModelo: material.salvarModelo,
  salvarTrocas: material.salvarTrocas,
  apagarModelo: material.apagarModelo,
  novoItemLista: material.novoItemLista,
  alternarItemLista: material.alternarItemLista,
  apagarItemLista: material.apagarItemLista,
  testarTexto: material.testarTexto,
  salvarSkillPainel: material.salvarSkillPainel,
  alternarSkill: material.alternarSkill,
  apagarSkill: material.apagarSkill,
  importarSkills: material.importarSkills,
  recarregarPasta: material.recarregarPasta,
  criarChave: material.criarChave,
  revogarChave: material.revogarChave,
  salvarConta: material.salvarConta,
  trocarSenha: material.trocarSenha,
  salvarSistema: material.salvarSistema,
  novoUsuario: material.novoUsuario,
  removerUsuario: material.removerUsuario,
  buscarNoGoogleMaps: operacao.buscarNoGoogleMaps,
  adicionarLugar: operacao.adicionarLugar,
  novoNegocio: operacao.novoNegocio,
  editarNegocio: operacao.editarNegocio,
  mudarEtapa: operacao.mudarEtapa,
  moverCartao: operacao.moverCartao,
  iniciarProspeccao: operacao.iniciarProspeccao,
  liberarProspeccao: operacao.liberarProspeccao,
  anotar: operacao.anotar,
  pausarConversa: operacao.pausarConversa,
  pausarConversaAvulsa: operacao.pausarConversaAvulsa,
  autorizarNovoContato: operacao.autorizarNovoContato,
  apagarNegocio: operacao.apagarNegocio,
  enviarDoPainel: operacao.enviarDoPainel,
  salvarTravas: operacao.salvarTravas,
  conectarWhatsapp: operacao.conectarWhatsapp,
  desconectarWhatsapp: operacao.desconectarWhatsapp,
  criarPrevia: operacao.criarPrevia,
  statusPrevia: operacao.statusPrevia,
  novaCobranca: operacao.novaCobranca,
  reenviarLinkCobranca: operacao.reenviarLinkCobranca,
  marcarPaga: operacao.marcarPaga,
  cancelarCobranca: operacao.cancelarCobranca,
  apagarCobranca: operacao.apagarCobranca,
  gerarPixMp: pagar.gerarPixMp,
  ligarTrava: travas.ligarTrava,
  ajustarTrava: travas.ajustarTrava,
  salvarPrecosAcao: travas.salvarPrecosAcao,
  restaurarPrecos: travas.restaurarPrecos,
};

class ErroHttp extends Error {
  constructor(readonly status: number, mensagem: string) {
    super(mensagem);
  }
}

function cabecalho(valor: string | string[] | undefined): string | undefined {
  const primeiro = Array.isArray(valor) ? valor[0] : valor;
  return primeiro?.split(",", 1)[0]?.trim() || undefined;
}

function origemDaRequisicao(req: NextApiRequest): string | null {
  try {
    // Atrás do Worker, Host identifica o backend, enquanto Origin identifica o painel.
    const urlPublica = process.env.APP_URL?.trim();
    if (urlPublica) {
      const { origin, protocol } = new URL(urlPublica);
      return protocol === "https:" || protocol === "http:" ? origin : null;
    }
    // Sem URL pública configurada, use o destino direto da requisição. X-Forwarded-Host pode vir do
    // cliente e não deve decidir qual Origin será aceita para ações com sessão.
    const host = cabecalho(req.headers.host);
    if (!host) return null;
    const encaminhado = cabecalho(req.headers["x-forwarded-proto"]);
    const protocolo = encaminhado ?? ((req.socket as typeof req.socket & { encrypted?: boolean }).encrypted ? "https" : "http");
    if (protocolo !== "http" && protocolo !== "https") return null;
    return new URL(`${protocolo}://${host}`).origin;
  } catch {
    return null;
  }
}

function origemValida(req: NextApiRequest): boolean {
  const esperada = origemDaRequisicao(req);
  const origem = cabecalho(req.headers.origin) ?? cabecalho(req.headers.referer);
  if (!esperada || !origem) return false;
  try {
    return new URL(origem).origin === esperada;
  } catch {
    return false;
  }
}

function caminhoInterno(destino: string, origem: string): string | null {
  if (!destino.startsWith("/") || destino.startsWith("//") || destino.includes("\\") || /[\u0000-\u001f\u007f]/.test(destino)) return null;
  try {
    const url = new URL(destino, origem);
    if (url.origin !== origem) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

async function lerCorpo(req: NextApiRequest): Promise<Buffer> {
  const tamanhoInformado = Number(req.headers["content-length"] ?? 0);
  if (Number.isFinite(tamanhoInformado) && tamanhoInformado > LIMITE_CORPO) {
    throw new ErroHttp(413, "O arquivo enviado excede o limite permitido.");
  }

  const partes: Buffer[] = [];
  let tamanho = 0;
  for await (const parte of req) {
    const buffer = Buffer.isBuffer(parte) ? parte : Buffer.from(parte);
    tamanho += buffer.byteLength;
    if (tamanho > LIMITE_CORPO) throw new ErroHttp(413, "O arquivo enviado excede o limite permitido.");
    partes.push(buffer);
  }
  return Buffer.concat(partes, tamanho);
}

async function argumentosDaRequisicao(req: NextApiRequest, acao: Acao): Promise<unknown[]> {
  const valorTipo = req.headers["content-type"];
  const tipo = (Array.isArray(valorTipo) ? valorTipo[0] : valorTipo)?.trim() ?? "";
  const tipoNormalizado = tipo.toLowerCase();
  const corpo = await lerCorpo(req);
  let argumentos: unknown[];

  if (tipoNormalizado.startsWith("multipart/form-data;")) {
    const campoMetadados = cabecalho(req.headers["x-digibusca-meta-field"]);
    if (!campoMetadados || !/^__digibusca_meta_[a-f0-9]{32}$/.test(campoMetadados)) {
      throw new ErroHttp(400, "Dados da ação inválidos.");
    }

    let formulario: FormData;
    try {
      const requisicaoWeb = new Request("http://localhost/", {
        method: "POST",
        headers: { "content-type": tipo },
        body: new Blob([Uint8Array.from(corpo)]),
      });
      formulario = await requisicaoWeb.formData();
    } catch {
      throw new ErroHttp(400, "O formulário enviado está inválido.");
    }

    const metadados = formulario.getAll(campoMetadados);
    if (metadados.length !== 1 || typeof metadados[0] !== "string") throw new ErroHttp(400, "Dados da ação inválidos.");
    let payload: unknown;
    try {
      payload = JSON.parse(metadados[0]);
    } catch {
      throw new ErroHttp(400, "Dados da ação inválidos.");
    }
    if (!payload || typeof payload !== "object" || !("argumentos" in payload) || !Array.isArray(payload.argumentos) || !("indiceFormulario" in payload) || typeof payload.indiceFormulario !== "number") {
      throw new ErroHttp(400, "Dados da ação inválidos.");
    }
    const demais = payload.argumentos;
    const indiceFormulario = payload.indiceFormulario;
    if (!Number.isInteger(indiceFormulario) || indiceFormulario < 0 || indiceFormulario > demais.length) {
      throw new ErroHttp(400, "Dados da ação inválidos.");
    }

    formulario.delete(campoMetadados);
    argumentos = [...demais];
    argumentos.splice(indiceFormulario, 0, formulario);
  } else if (tipoNormalizado.startsWith("application/json")) {
    let payload: unknown;
    try {
      payload = JSON.parse(corpo.toString("utf8"));
    } catch {
      throw new ErroHttp(400, "Dados da ação inválidos.");
    }
    if (!payload || typeof payload !== "object" || !("argumentos" in payload) || !Array.isArray(payload.argumentos)) {
      throw new ErroHttp(400, "Dados da ação inválidos.");
    }
    argumentos = payload.argumentos;
  } else {
    throw new ErroHttp(415, "Formato de envio não aceito.");
  }

  if (argumentos.length !== acao.length) throw new ErroHttp(400, "Quantidade de argumentos inválida.");
  return argumentos;
}

function respostaSegura(resultado: unknown, origem: string): unknown {
  if (!resultado || typeof resultado !== "object" || !("ir" in resultado) || typeof resultado.ir !== "string") return resultado;
  const destino = caminhoInterno(resultado.ir, origem);
  return destino ? { ...resultado, ir: destino } : { ok: false, mensagem: "Destino de navegação inválido." };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, mensagem: "Método não aceito." });
  }
  if (!origemValida(req)) return res.status(403).json({ ok: false, mensagem: "Origem da solicitação inválida." });

  const nome = cabecalho(req.headers["x-digibusca-acao"]);
  const acao = nome ? permitidas[nome] : undefined;
  if (!nome || !acao) return res.status(404).json({ ok: false, mensagem: "Ação não encontrada." });

  const origem = origemDaRequisicao(req);
  if (!origem) return res.status(400).json({ ok: false, mensagem: "Não foi possível validar o destino da ação." });

  try {
    const resultado = await withRequestContext(req, res, async () => {
      if (!PUBLICAS.has(nome)) await exigirUsuario();
      const argumentos = await argumentosDaRequisicao(req, acao);
      return await acao(...argumentos);
    });
    const seguro = respostaSegura(resultado, origem);
    return res.status(200).json(seguro === undefined ? { ok: true } : seguro);
  } catch (erro) {
    if (erro instanceof ErroHttp) return res.status(erro.status).json({ ok: false, mensagem: erro.message });
    if (erro instanceof LoginNecessario) return res.status(200).json({ ok: true, ir: erro.destino });

    if (erro instanceof RedirecionarPagina) {
      const destino = caminhoInterno(erro.destino, origem);
      if (destino) return res.status(200).json({ ok: true, ir: destino });
      return res.status(400).json({ ok: false, mensagem: "Destino de navegação inválido." });
    }

    console.error(`[acoes] Falha na ação ${nome}`);
    return res.status(500).json({ ok: false, mensagem: "Não foi possível concluir a ação." });
  }
}
