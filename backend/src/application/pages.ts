import QRCode from "qrcode";

import { ativo, configConversa, configGeral, enderecoPublico, instalado, resumoIntegracoes } from "@/backend/config/app";
import { getRequestContext } from "@/backend/config/requestContext";
import { exigirUsuario, usuarioAtual } from "@/backend/config/session";
import { db } from "@/backend/data/database";
import { urlMidia } from "@/backend/data/media";
import { enderecosWebhook } from "@/backend/application/webhooks";
import { enviosDeHoje, prospeccoesIniciadasHoje, situacaoEnvio } from "@/backend/application/conversation";
import { gastoDeHojeUsd, lerPrecos, resumoCustos, type Periodo } from "@/backend/application/costs";
import { garantirEtapasEsteiraAtualizadas, numerosDaSemana } from "@/backend/application/businesses";
import { candidatos, marcacoes, VARIAVEIS, type Troca } from "@/backend/application/previewModels";
import { lerAgente } from "@/backend/application/aiConfig";
import { dentroDoHorario, lerTravas } from "@/backend/application/guards";
import { garantirModelosProntos } from "@/backend/data/seed";
import { REPO_PADRAO, type Referencia } from "@/backend/application/skills";
import { conferirPagamento } from "@/backend/integrations/checkout";
import { iaLigada } from "@/backend/integrations/aiModel";
import { transcricaoLigada, vozLigada } from "@/backend/integrations/voice";
import { situacaoWhatsapp } from "@/backend/integrations/whatsApp";
import { inicioDoDia } from "@/backend/domain/conversationRules";
import { AGENTES, ETAPAS, MOTIVOS, NOME_MOTIVO, brl, type Motivo } from "@/backend/domain/stages";
import { GRUPOS, grupo as pegarGrupo, type GrupoId } from "@/backend/domain/connections";
import { numeroLegivel } from "@/backend/domain/phone";
import { ROTAS } from "@/backend/http/apiCatalog";
import { RedirecionarPagina } from "@/backend/application/redirects";

export class PaginaNaoEncontrada extends Error {
  constructor(mensagem = "Página não encontrada.") {
    super(mensagem);
    this.name = "PaginaNaoEncontrada";
  }
}

const primeiroParametro = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor);

const MENU = [
  {
    nome: "Operação",
    itens: [
      { href: "/", nome: "Visão geral", icone: "visao" },
      { href: "/esteira", nome: "Esteira", icone: "esteira" },
      { href: "/busca", nome: "Busca", icone: "busca" },
      { href: "/conversas", nome: "Conversas", icone: "conversas" },
      { href: "/travas", nome: "Travas", icone: "escudo" },
    ],
  },
  {
    nome: "Material",
    itens: [
      { href: "/previas", nome: "Prévias e modelos", icone: "previas" },
      { href: "/skills", nome: "Skills dos agentes", icone: "skills" },
      { href: "/lista-negra", nome: "Lista negra", icone: "lista" },
    ],
  },
  {
    nome: "Dinheiro",
    itens: [
      { href: "/cobrancas", nome: "Cobranças", icone: "cobrancas" },
      { href: "/custos", nome: "Custos", icone: "dinheiro" },
    ],
  },
  {
    nome: "Sistema",
    itens: [
      { href: "/conexoes", nome: "Conexões", icone: "conexoes" },
      { href: "/chaves", nome: "API e chaves", icone: "chaves" },
      { href: "/conta", nome: "Conta e sistema", icone: "conta" },
    ],
  },
] as const;

/** Dados do layout protegido, incluindo contagem e navegação do menu. */
export async function carregarPainel() {
  const usuario = await exigirUsuario();
  await garantirEtapasEsteiraAtualizadas();
  const [geral, resumo, respostasNaoLidas, conversasAvulsasNaoLidas] = await Promise.all([
    configGeral(),
    resumoIntegracoes(),
    db.evento.groupBy({
      by: ["negocioId"],
      where: { tipo: "RESPOSTA_RECEBIDA", lidaEm: null, negocioId: { not: null } },
      _count: { _all: true },
    }),
    db.conversaAvulsa.count({ where: { naoLidas: { gt: 0 } } }),
  ]);
  const naoLidas = respostasNaoLidas.length + conversasAvulsasNaoLidas;
  const grupos = MENU.map((grupo) => ({
    ...grupo,
    itens: grupo.itens.map((item) => item.href === "/conversas" ? { ...item, conta: naoLidas } : item),
  }));
  const conexoes = {
    checkout: !!resumo.checkout?.ativo,
    whatsapp: !!resumo.whatsapp?.ativo,
    busca: !!resumo.busca?.ativo,
    email: !!resumo.email?.ativo,
  };
  return { usuario, geral, resumo, naoLidas, grupos, conexoes };
}

/** Dados da visão geral. */
export async function carregarVisaoGeral() {
  const eu = await exigirUsuario();
  const [n, resumo, responderam, leadsEncontrados, pendentes, feed, total] = await Promise.all([
    numerosDaSemana(),
    resumoIntegracoes(),
    db.negocio.findMany({
      where: { etapa: "RESPONDEU", conversaPausada: false },
      orderBy: { etapaEm: "desc" },
      take: 4,
      select: { id: true, nome: true, cidade: true, etapaEm: true },
    }),
    db.negocio.findMany({
      where: { etapa: "ENCONTRADO", whatsapp: { not: null }, semWhatsapp: false, conversaPausada: false },
      orderBy: { etapaEm: "asc" },
      take: 100,
      select: { id: true, nome: true, cidade: true, etapaEm: true, whatsapp: true, semWhatsapp: true, conversaPausada: true, prospeccaoEmAndamento: true, prospeccaoIniciadaEm: true, contatadoEm: true },
    }),
    db.cobranca.aggregate({
      where: { status: { in: ["ABERTA", "PENDENTE"] }, expiraEm: { gt: new Date() } },
      _sum: { valor: true },
      _count: { _all: true },
    }),
    db.evento.findMany({
      orderBy: { criadoEm: "desc" },
      take: 10,
      select: {
        id: true,
        texto: true,
        agente: true,
        agenteNome: true,
        criadoEm: true,
        negocio: { select: { id: true, nome: true } },
      },
    }),
    db.negocio.count(),
  ]);
  const leadsDisponiveis = leadsEncontrados.filter((lead) => !lead.prospeccaoEmAndamento && !lead.prospeccaoIniciadaEm && !lead.contatadoEm);
  const prospeccoesPendentes = leadsDisponiveis
    .slice(0, 4)
    .map(({ id, nome, cidade, etapaEm }) => ({ id, nome, cidade, etapaEm }));
  const maisProspecoesPendentes = leadsDisponiveis.length > 4;
  return {
    primeiroNome: eu.nome.split(" ")[0],
    atual: n.atual,
    anterior: n.anterior,
    resumo,
    responderam,
    prospeccoesPendentes,
    maisProspecoesPendentes,
    pendentes,
    feed,
    total,
  };
}

export async function carregarChaves() {
  await exigirUsuario();
  const [chaves, base] = await Promise.all([
    db.chaveApi.findMany({
      orderBy: { criadoEm: "desc" },
      select: { id: true, nome: true, prefixo: true, ativa: true, ultimoUsoEm: true },
    }),
    enderecoPublico(),
  ]);
  const prompt = `Você opera a prospecção pelo sistema em ${base}.\n1. Leia GET ${base}/api/v1 (o mapa da API) e GET ${base}/api/v1/skills?conteudo=1.\n2. Siga a skill 00-operador-digibusca e as de prospecção.\n3. Use sempre o header Authorization: Bearer <CHAVE>.`;
  const nomes = [...new Set(ROTAS.map((rota) => rota.area))];
  const areas = nomes.map((nome) => ({ nome, quantidade: ROTAS.filter((rota) => rota.area === nome).length }));
  return { chaves, base, prompt, areas };
}

export async function carregarCobrancas() {
  await exigirUsuario();
  const [lista, checkoutAtivo, base, pagas, abertas] = await Promise.all([
    db.cobranca.findMany({
      orderBy: { criadoEm: "desc" },
      take: 100,
      select: {
        id: true,
        titulo: true,
        token: true,
        valor: true,
        provedor: true,
        status: true,
        nomeCliente: true,
        email: true,
        agenteNome: true,
        parcelasSemJuros: true,
        pedirEnderecoEntrega: true,
        criadoEm: true,
        negocio: { select: { id: true, nome: true } },
      },
    }),
    ativo("checkout"),
    enderecoPublico(),
    db.cobranca.aggregate({ where: { status: "PAGA" }, _sum: { valor: true }, _count: { _all: true } }),
    db.cobranca.aggregate({ where: { status: { in: ["ABERTA", "PENDENTE"] }, expiraEm: { gt: new Date() } }, _sum: { valor: true }, _count: { _all: true } }),
  ]);
  // Só o identificador do provedor vai para a UI; `valores` pode conter segredos.
  const checkout = checkoutAtivo ? { id: checkoutAtivo.id } : null;
  return { lista, checkout, base, pagas, abertas };
}

export async function carregarConexoes(g?: string, p?: string) {
  await exigirUsuario();
  const grupoId: GrupoId = GRUPOS.some((grupo) => grupo.id === g) ? g as GrupoId : "checkout";
  const [resumo, webhooks] = await Promise.all([resumoIntegracoes(), enderecosWebhook()]);
  return { grupos: GRUPOS, grupoId, p, resumo, webhooks };
}

export async function carregarConta() {
  const eu = await exigirUsuario();
  const [geral, usuarios] = await Promise.all([
    configGeral(),
    db.usuario.findMany({ orderBy: { criadoEm: "asc" }, select: { id: true, nome: true, email: true } }),
  ]);
  return { eu, geral, usuarios };
}

export async function carregarCustos(p?: string) {
  await exigirUsuario();
  const periodo: Periodo = p === "hoje" || p === "7d" || p === "mes" ? p : "30d";
  const [r, precos, base] = await Promise.all([resumoCustos(periodo), lerPrecos(), enderecoPublico()]);
  return { r, precos, base, periodo };
}

export async function carregarEsteira(qPedido?: string) {
  await exigirUsuario();
  const q = qPedido?.trim() || undefined;
  const negocios = await db.negocio.findMany({
    where: q ? { OR: [{ nome: { contains: q } }, { cidade: { contains: q } }, { categoria: { contains: q } }] } : {},
    orderBy: [{ etapaEm: "desc" }],
    take: 600,
    select: {
      id: true,
      nome: true,
      cidade: true,
      etapa: true,
      etapaEm: true,
      criadoEm: true,
      valorFechado: true,
      motivoDescarte: true,
      semWhatsapp: true,
      conversaPausada: true,
      naoContatar: true,
      prospeccaoEmAndamento: true,
      prospeccaoAviso: true,
      whatsapp: true,
      eventos: {
        orderBy: { criadoEm: "desc" },
        take: 1,
        where: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA", "NOTA"] } },
        select: { texto: true },
      },
    },
  });
  const cartoes = negocios.map((n) => ({
    id: n.id,
    nome: n.nome,
    cidade: n.cidade,
    etapa: n.etapa,
    ultimo: n.eventos[0]?.texto ?? null,
    quando: relativeTime(n.etapaEm ?? n.criadoEm),
    valor: n.valorFechado ? brl(n.valorFechado) : null,
    prospeccaoEmAndamento: !!n.prospeccaoEmAndamento,
    prospeccaoAviso: n.prospeccaoAviso,
    naoContatar: !!n.naoContatar,
    alerta: n.etapa === "DESCARTADO"
      ? (NOME_MOTIVO[n.motivoDescarte as Motivo] ?? null)
      : !n.whatsapp
        ? "Sem WhatsApp cadastrado"
        : n.semWhatsapp
          ? "Número sem WhatsApp"
          : n.conversaPausada
            ? "Conversa parada"
            : null,
  }));
  return { cartoes, q: q ?? "" };
}

function relativeTime(data: Date) {
  const segundos = (Date.now() - data.getTime()) / 1000;
  if (segundos < 60) return "agora";
  if (segundos < 3600) return `há ${Math.floor(segundos / 60)} min`;
  if (segundos < 86400) return `há ${Math.floor(segundos / 3600)} h`;
  if (segundos < 86400 * 7) return `há ${Math.floor(segundos / 86400)} d`;
  return data.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export async function carregarListaNegra() {
  await exigirUsuario();
  const itens = await db.itemListaNegra.findMany({
    orderBy: [{ ativo: "desc" }, { criadoEm: "asc" }],
    select: { id: true, termo: true, tipo: true, substituicao: true, motivo: true, ativo: true },
  });
  return { itens };
}

export async function carregarBusca() {
  await exigirUsuario();
  const [configurado, achados] = await Promise.all([
    ativo("busca"),
    db.negocio.count({ where: { origem: "busca" } }),
  ]);
  return { cfg: !!configurado, achados };
}

export async function carregarPrevias() {
  await exigirUsuario();
  await garantirModelosProntos();
  const [modelosBrutos, previas, base] = await Promise.all([
    db.modelo.findMany({
      orderBy: { atualizadoEm: "desc" },
      select: { id: true, nome: true, html: true, ativo: true, atualizadoEm: true, _count: { select: { previas: true } } },
    }),
    db.previa.findMany({
      orderBy: { criadoEm: "desc" },
      take: 40,
      select: {
        id: true,
        slug: true,
        status: true,
        visitas: true,
        criadoEm: true,
        expiraEm: true,
        negocio: { select: { id: true, nome: true } },
        modelo: { select: { nome: true } },
      },
    }),
    enderecoPublico(),
  ]);
  // O HTML dos modelos não é necessário na listagem; só a contagem de variáveis.
  const modelos = modelosBrutos.map(({ html, ...modelo }) => ({ ...modelo, variaveis: marcacoes(html).length }));
  return { modelos, previas, base };
}

export async function carregarModelo(id: string) {
  await exigirUsuario();
  const m = await db.modelo.findUnique({ where: { id }, include: { _count: { select: { previas: true } } } });
  if (!m) throw new PaginaNaoEncontrada("Modelo não encontrado.");
  const trocas = jsonValido<Troca[]>(m.trocas, []);
  const lista = candidatos(m.html);
  for (const troca of trocas) {
    if (!lista.some((candidato) => candidato.texto === troca.de)) lista.unshift({ texto: troca.de, onde: "troca salva", sugestao: troca.para });
  }
  const ids = new Set<string>(VARIAVEIS.map((variavel) => variavel.id));
  const proprias = [...new Set([...marcacoes(m.html), ...trocas.map((troca) => troca.para)])].filter((variavel) => !ids.has(variavel));
  const listaComSelecao = lista.map((candidato) => ({
    ...candidato,
    selecionado: trocas.find((troca) => troca.de === candidato.texto)?.para ?? "",
  }));
  return { m, lista: listaComSelecao, variaveis: VARIAVEIS, proprias };
}

export async function carregarNegocio(id: string) {
  await exigirUsuario();
  const n = await db.negocio.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      whatsapp: true,
      telefone: true,
      cidade: true,
      categoria: true,
      endereco: true,
      site: true,
      instagram: true,
      nota: true,
      avaliacoes: true,
      linkMaps: true,
      origem: true,
      etapa: true,
      etapaEm: true,
      valorFechado: true,
      motivoDescarte: true,
      observacoes: true,
      semWhatsapp: true,
      respostaAutomatica: true,
      conversaPausada: true,
      naoContatar: true,
      prospeccaoEmAndamento: true,
      prospeccaoAviso: true,
      criadoEm: true,
      eventos: {
        orderBy: { criadoEm: "desc" },
        select: { id: true, tipo: true, texto: true, agente: true, agenteNome: true, criadoEm: true, midia: true, transcricao: true, porIa: true },
      },
      previas: {
        orderBy: { criadoEm: "desc" },
        select: {
          id: true,
          slug: true,
          status: true,
          visitas: true,
          vistaEm: true,
          expiraEm: true,
          modelo: { select: { nome: true } },
        },
      },
      cobrancas: {
        orderBy: { criadoEm: "desc" },
        select: { id: true, titulo: true, valor: true, status: true, token: true },
      },
    },
  });
  if (!n) throw new PaginaNaoEncontrada("Negócio não encontrado.");
  const [modelosBrutos, base, checkoutAtivo] = await Promise.all([
    db.modelo.findMany({ where: { ativo: true }, orderBy: { atualizadoEm: "desc" }, select: { id: true, nome: true, html: true } }),
    enderecoPublico(),
    ativo("checkout"),
  ]);
  const padrao = new Set<string>(VARIAVEIS.map((variavel) => variavel.id));
  const listaModelos = modelosBrutos.map((modelo) => ({ id: modelo.id, nome: modelo.nome, extras: marcacoes(modelo.html).filter((variavel) => !padrao.has(variavel)) }));
  return { n, listaModelos, base, checkout: checkoutAtivo?.id ?? null, etapas: ETAPAS, motivos: MOTIVOS };
}

export async function carregarSkills() {
  await exigirUsuario();
  const originais = await db.skill.findMany({
    orderBy: { slug: "asc" },
    select: { id: true, slug: true, nome: true, descricao: true, ativa: true, origem: true, conteudo: true },
  });
  const skills = originais.map(({ conteudo, ...skill }) => ({ ...skill, minutos: Math.max(1, Math.round(conteudo.split(/\s+/).length / 220)) }));
  const ativas = skills.filter((skill) => skill.ativa).length;
  const leitura = Math.round(originais.filter((skill) => skill.ativa).reduce((total, skill) => total + skill.conteudo.split(/\s+/).length, 0) / 220);
  return { skills, ativas, leitura, repoPadrao: REPO_PADRAO };
}

export async function carregarSkill(slug: string) {
  await exigirUsuario();
  const registro = await db.skill.findUnique({ where: { slug }, select: { id: true, slug: true, nome: true, descricao: true, conteudo: true, referencias: true, ativa: true, origem: true, fonte: true } });
  if (!registro) throw new PaginaNaoEncontrada("Skill não encontrada.");
  const { referencias: jsonReferencias, ...s } = registro;
  const refs = jsonValido<Referencia[]>(jsonReferencias, []).map(({ nome }) => ({ nome }));
  return { s, refs };
}

export async function carregarTravas() {
  await exigirUsuario();
  const [t, hoje, prospectadosHoje, iaHoje, usd, precos] = await Promise.all([
    lerTravas(),
    enviosDeHoje(),
    prospeccoesIniciadasHoje(),
    db.evento.count({ where: { porIa: true, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: inicioDoDia() } } }),
    gastoDeHojeUsd(),
    lerPrecos(),
  ]);
  const gastoReais = usd * precos.dolar;
  const ligadas = Object.values(t).filter((trava) => trava.ligado).length;
  const noHorario = dentroDoHorario(t.horario);
  return { t, hoje, prospectadosHoje, iaHoje, gastoReais, ligadas, noHorario };
}

type ItemListaConversa = {
  chave: string;
  href: string;
  nome: string;
  em: Date;
  previa: string;
  nossa: boolean;
  audio: boolean;
  automatica: boolean;
  naoLidas: number;
  pausada?: boolean;
  naoContatar?: boolean;
  rascunho?: boolean;
  ia?: boolean;
  avulsa?: boolean;
  etapa?: string;
};

/** Carrega a lista e a conversa aberta. Também aplica as marcações de leitura da tela antiga. */
export async function carregarConversas(searchParams: { n?: string | string[]; a?: string | string[]; f?: string | string[]; ver?: string | string[] } = {}) {
  await exigirUsuario();
  const selecionado = primeiroParametro(searchParams.n);
  const avulsaId = primeiroParametro(searchParams.a);
  const f = primeiroParametro(searchParams.f) ?? "todas";
  const ver = primeiroParametro(searchParams.ver) ?? "prospeccao";
  const todas = ver === "todas";
  const tipos = ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"];

  // A primeira visita marca o histórico antigo como lido para não exibir alertas acumulados.
  if (!(await db.config.findUnique({ where: { chave: "versao.lidas" } }))) {
    await db.evento.updateMany({ where: { tipo: "RESPOSTA_RECEBIDA", lidaEm: null }, data: { lidaEm: new Date() } });
    await db.config.create({ data: { chave: "versao.lidas", valor: "1" } });
  }
  if (selecionado) await db.evento.updateMany({ where: { negocioId: selecionado, tipo: "RESPOSTA_RECEBIDA", lidaEm: null }, data: { lidaEm: new Date() } });
  if (avulsaId) await db.conversaAvulsa.updateMany({ where: { id: avulsaId }, data: { naoLidas: 0 } });

  const [s, cfg, hoje, eventosRecentes, totalNovas, iaHoje, agente, ia, voz, transcricao, avulsas, totalAvulsas] = await Promise.all([
    situacaoWhatsapp(),
    configConversa(),
    enviosDeHoje(),
    db.evento.findMany({
      where: { tipo: { in: tipos } },
      orderBy: { criadoEm: "desc" },
      take: 300,
      select: { id: true, negocioId: true, tipo: true, criadoEm: true, texto: true, midia: true, transcricao: true, automatica: true },
    }),
    db.evento.count({ where: { tipo: "RESPOSTA_RECEBIDA", lidaEm: null } }),
    db.evento.aggregate({ where: { porIa: true, criadoEm: { gte: inicioDoDia() } }, _count: { _all: true }, _sum: { tokens: true } }),
    lerAgente(),
    iaLigada(),
    vozLigada(),
    transcricaoLigada(),
    todas
      ? db.conversaAvulsa.findMany({ orderBy: { ultimaEm: "desc" }, take: 150, include: { mensagens: { orderBy: { criadoEm: "desc" }, take: 1 } } })
      : Promise.resolve([]),
    db.conversaAvulsa.count(),
  ]);
  const recentesPorNegocio = new Set<string>();
  const ultimasBrutas = eventosRecentes.filter((evento) => {
    if (!evento.negocioId || recentesPorNegocio.has(evento.negocioId) || recentesPorNegocio.size >= 120) return false;
    recentesPorNegocio.add(evento.negocioId);
    return true;
  });
  const idsNegocio = ultimasBrutas.map((evento) => evento.negocioId);
  const lotesIds = Array.from({ length: Math.ceil(idsNegocio.length / 30) }, (_, indice) => idsNegocio.slice(indice * 30, (indice + 1) * 30));
  const [negociosAgrupados, respostasAgrupadas, rascunhosAgrupados, eventosIaAgrupados] = await Promise.all([
    Promise.all(lotesIds.map((ids) => db.negocio.findMany({
      where: { id: { in: ids } },
      take: ids.length,
      select: { id: true, nome: true, etapa: true, whatsapp: true, conversaPausada: true, naoContatar: true },
    }))),
    Promise.all(lotesIds.map((ids) => db.evento.findMany({
      where: { negocioId: { in: ids }, tipo: "RESPOSTA_RECEBIDA", lidaEm: null },
      select: { negocioId: true, automatica: true },
    }))),
    Promise.all(lotesIds.map((ids) => db.evento.findMany({ where: { negocioId: { in: ids }, tipo: "RASCUNHO_IA" }, select: { negocioId: true } }))),
    Promise.all(lotesIds.map((ids) => db.evento.findMany({ where: { negocioId: { in: ids }, porIa: true }, select: { negocioId: true } }))),
  ]);
  const negociosRecentes = negociosAgrupados.flat();
  const respostasRecentes = respostasAgrupadas.flat();
  const rascunhosRecentes = rascunhosAgrupados.flat();
  const eventosIaRecentes = eventosIaAgrupados.flat();
  const negocioPorId = new Map(negociosRecentes.map((negocio) => [negocio.id, negocio]));
  const ultimas = ultimasBrutas.map((evento) => ({ ...evento, negocio: negocioPorId.get(evento.negocioId) ?? null }));
  const lidasPorNegocio = new Map<string, number>();
  for (const resposta of respostasRecentes) {
    lidasPorNegocio.set(resposta.negocioId, (lidasPorNegocio.get(resposta.negocioId) ?? 0) + 1);
  }
  const comRascunho = new Set(rascunhosRecentes.map((item) => item.negocioId));
  const comIa = new Set(eventosIaRecentes.map((item) => item.negocioId));
  const ultimasComNegocio = ultimas.filter((evento) => !!evento.negocio);
  const q = (extra: Record<string, string>) => {
    const parametros = new URLSearchParams({ ...(todas ? { ver: "todas" } : { f }), ...extra });
    return `/conversas?${parametros}`;
  };

  let lista: ItemListaConversa[] = ultimasComNegocio.map((evento) => {
    const negocio = evento.negocio!;
    return {
      chave: `n-${negocio.id}`,
      href: q({ n: negocio.id }),
      nome: negocio.nome,
      em: evento.criadoEm,
      previa: evento.midia === "audio" ? (evento.transcricao || "Mensagem de voz") : evento.texto,
      nossa: evento.tipo === "MENSAGEM_ENVIADA",
      audio: evento.midia === "audio",
      automatica: evento.automatica,
      naoLidas: lidasPorNegocio.get(negocio.id) ?? 0,
      pausada: negocio.conversaPausada,
      naoContatar: negocio.naoContatar,
      rascunho: comRascunho.has(negocio.id),
      ia: comIa.has(negocio.id),
      etapa: negocio.etapa,
    };
  });
  if (todas) {
    lista = [
      ...lista,
      ...avulsas.map((c) => {
        const mensagem = c.mensagens[0];
        return {
          chave: `a-${c.id}`,
          href: q({ a: c.id }),
          nome: c.nome || numeroLegivel(c.telefone) || c.jid.split("@")[0],
          em: c.ultimaEm,
          previa: mensagem ? (mensagem.midia === "audio" ? (mensagem.transcricao || "Mensagem de voz") : mensagem.texto) : "",
          nossa: !!mensagem?.deMim,
          audio: mensagem?.midia === "audio",
          automatica: !!mensagem?.automatica,
          naoLidas: c.naoLidas,
          pausada: c.conversaPausada,
          avulsa: true,
        };
      }),
    ].sort((a, b) => +b.em - +a.em);
  } else {
    lista = lista.filter((item) => (f === "novas" ? item.naoLidas > 0 || item.rascunho : f === "paradas" ? item.pausada : f === "ia" ? item.ia || item.rascunho : true));
  }
  const conversa = selecionado
    ? await db.negocio.findUnique({
        where: { id: selecionado },
        select: {
          id: true,
          nome: true,
          whatsapp: true,
          etapa: true,
          respostaAutomatica: true,
          conversaPausada: true,
          naoContatar: true,
          eventos: {
            where: { tipo: { in: [...tipos, "NOTA", "RASCUNHO_IA"] } },
            orderBy: { criadoEm: "desc" },
            take: 500,
            select: { id: true, tipo: true, texto: true, criadoEm: true, midia: true, midiaArquivo: true, transcricao: true, automatica: true, porIa: true, tokens: true, agente: true, agenteNome: true },
          },
          previas: { where: { status: { not: "DESCARTADA" } }, orderBy: { criadoEm: "desc" }, take: 1, select: { slug: true } },
        },
      })
    : null;
  const avulsa = !conversa && avulsaId
    ? await db.conversaAvulsa.findUnique({
        where: { id: avulsaId },
        select: {
          id: true,
          nome: true,
          telefone: true,
          jid: true,
          conversaPausada: true,
          mensagens: { orderBy: { criadoEm: "desc" }, take: 500, select: { id: true, deMim: true, texto: true, criadoEm: true, midia: true, midiaArquivo: true, transcricao: true, automatica: true, iaRespostaErro: true } },
        },
      })
    : null;
  const falhaTranscricaoAvulsa = avulsa?.mensagens.find((mensagem) => mensagem.iaRespostaErro?.startsWith("Falha na transcrição:"))?.iaRespostaErro ?? null;
  let envio: Awaited<ReturnType<typeof situacaoEnvio>> | null = null;
  let base = "";
  if (conversa) [envio, base] = await Promise.all([situacaoEnvio(conversa.id), enderecoPublico()]);
  const conectado = s.estado === "conectado";
  const aberta = !!(conversa || avulsa);
  const itensNegocio = conversa
    ? [...conversa.eventos].reverse()
        .filter((evento) => evento.tipo !== "RASCUNHO_IA")
        .map((evento) => evento.tipo === "NOTA"
          ? { id: evento.id, nota: evento.texto, em: evento.criadoEm }
          : {
              id: evento.id,
              nossa: evento.tipo === "MENSAGEM_ENVIADA",
              texto: evento.texto,
              em: evento.criadoEm,
              midia: evento.midia,
              midiaUrl: urlMidia(evento.midiaArquivo),
              transcricao: evento.transcricao,
              automatica: evento.automatica,
              porIa: evento.porIa,
              tokens: evento.tokens,
              autor: evento.tipo === "MENSAGEM_ENVIADA" ? (evento.agenteNome ?? AGENTES[evento.agente] ?? null) : null,
              podeTranscrever: true,
            })
    : [];
  const rascunho = conversa?.eventos.find((evento) => evento.tipo === "RASCUNHO_IA");
  const itensAvulsa = avulsa
    ? [...(avulsa.mensagens ?? [])].reverse().map((mensagem) => ({
        id: mensagem.id,
        nossa: mensagem.deMim,
        texto: mensagem.texto,
        em: mensagem.criadoEm,
        midia: mensagem.midia,
        midiaUrl: urlMidia(mensagem.midiaArquivo),
        transcricao: mensagem.transcricao,
        automatica: mensagem.automatica,
      }))
    : [];

  return {
    s,
    cfg,
    hoje,
    lista,
    totalNovas,
    totalAvulsas,
    selecionado: selecionado ?? null,
    avulsaId: avulsaId ?? null,
    f,
    todas,
    iaHoje,
    agente,
    ia,
    voz,
    transcricao,
    conversa,
    avulsa,
    falhaTranscricaoAvulsa,
    envio,
    base,
    conectado,
    aberta,
    itensNegocio,
    rascunho: rascunho ? { id: rascunho.id, texto: rascunho.texto, transcricao: rascunho.transcricao, tokens: rascunho.tokens } : null,
    itensAvulsa,
  };
}

export async function carregarEntrar() {
  if (!(await instalado())) throw new RedirecionarPagina("/criar");
  if (await usuarioAtual()) throw new RedirecionarPagina("/");
  const { nomeSistema } = await configGeral();
  return { nomeSistema };
}

export async function carregarEsqueciSenha() {
  const { nomeSistema } = await configGeral();
  return { nomeSistema };
}

export async function carregarInstalacao() {
  if (await instalado()) throw new RedirecionarPagina("/entrar");
  return {};
}

const PASSOS_INSTALACAO: { id: GrupoId | "pronto"; nome: string }[] = [
  { id: "checkout", nome: "Checkout" },
  { id: "whatsapp", nome: "WhatsApp" },
  { id: "busca", nome: "Busca" },
  { id: "email", nome: "E-mail" },
  { id: "pronto", nome: "Pronto" },
];

export async function carregarPassoInstalacao(passo: string, p?: string | string[]) {
  await exigirUsuario();
  if (!PASSOS_INSTALACAO.some((item) => item.id === passo)) throw new PaginaNaoEncontrada("Passo de instalação não encontrado.");
  const [geral, resumo, webhooks] = await Promise.all([configGeral(), resumoIntegracoes(), enderecosWebhook()]);
  return { passo, p: primeiroParametro(p), geral, resumo, webhooks, pergunta: passo === "pronto" ? null : pegarGrupo(passo as GrupoId).pergunta };
}

const COBRANCA_PUBLICA = {
  id: true,
  token: true,
  titulo: true,
  descricao: true,
  valor: true,
  email: true,
  nomeCliente: true,
  provedor: true,
  status: true,
  urlPagamento: true,
  pixCopiaCola: true,
  expiraEm: true,
} as const;

export async function carregarPagamento(
  token: string,
  searchParams: { payment_id?: string | string[]; collection_id?: string | string[]; transaction_nsu?: string | string[]; slug?: string | string[]; order_nsu?: string | string[] } = {},
) {
  let c = await db.cobranca.findUnique({ where: { token }, select: COBRANCA_PUBLICA });
  if (!c) throw new PaginaNaoEncontrada("Cobrança não encontrada.");
  if ((c.status === "ABERTA" || c.status === "PENDENTE") && c.provedor !== "pix_manual") {
    const url = new URL(getRequestContext()?.req.url ?? "/", "http://localhost");
    const pagamentoId = primeiroParametro(searchParams.payment_id)
      ?? primeiroParametro(searchParams.collection_id)
      ?? url.searchParams.get("payment_id")
      ?? url.searchParams.get("collection_id")
      ?? undefined;
    const transactionNsu = primeiroParametro(searchParams.transaction_nsu) ?? url.searchParams.get("transaction_nsu") ?? undefined;
    const slug = primeiroParametro(searchParams.slug) ?? url.searchParams.get("slug") ?? undefined;
    const orderNsu = primeiroParametro(searchParams.order_nsu) ?? url.searchParams.get("order_nsu") ?? undefined;
    const infinitePay = c.provedor === "infinitepay" && transactionNsu && slug && (!orderNsu || orderNsu === c.token)
      ? { transactionNsu, slug }
      : undefined;
    await conferirPagamento(c.id, { pagamentoId, infinitePay });
    const atualizada = await db.cobranca.findUnique({ where: { token }, select: COBRANCA_PUBLICA });
    if (!atualizada) throw new PaginaNaoEncontrada("Cobrança não encontrada.");
    c = atualizada;
  }
  const { nomeSistema } = await configGeral();
  const vencida = c.expiraEm < new Date() && c.status !== "PAGA";
  const aberta = !vencida && (c.status === "ABERTA" || c.status === "PENDENTE");
  const qrManual = aberta && c.provedor === "pix_manual" && c.pixCopiaCola
    ? await QRCode.toDataURL(c.pixCopiaCola, { margin: 1, width: 440 })
    : null;
  return { c, nomeSistema, vencida, aberta, qrManual };
}

export async function carregarRedefinirSenha(token: string) {
  const { nomeSistema } = await configGeral();
  return { token, nomeSistema };
}

function jsonValido<T>(valor: string, padrao: T): T {
  try {
    return JSON.parse(valor) as T;
  } catch {
    return padrao;
  }
}
