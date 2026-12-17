/** Registros mantidos no banco do DigiBusca. Relações são carregadas quando solicitadas. */
export interface Usuario {
  id: string;
  nome: string;
  email: string;
  senhaHash: string;
  versaoSessao: number;
  criadoEm: Date;
  tokens?: TokenSenha[];
}

export interface TokenSenha {
  id: string;
  usuarioId: string;
  hash: string;
  expiraEm: Date;
  usadoEm: Date | null;
}

export interface Config {
  chave: string;
  valor: string;
  atualizadoEm: Date;
}

export interface Negocio {
  id: string;
  nome: string;
  whatsapp: string | null;
  telefone: string | null;
  cidade: string | null;
  categoria: string | null;
  endereco: string | null;
  site: string | null;
  instagram: string | null;
  nota: number | null;
  avaliacoes: number | null;
  linkMaps: string | null;
  placeId: string | null;
  foto: string | null;
  origem: string;
  etapa: string;
  etapaEm: Date | null;
  valorFechado: number | null;
  motivoDescarte: string | null;
  observacoes: string | null;
  whatsappJid: string | null;
  semWhatsapp: boolean;
  respostaAutomatica: boolean;
  conversaPausada: boolean;
  naoContatar: boolean;
  prospeccaoAviso: string | null;
  prospeccaoRetomarEm: Date | null;
  prospeccaoEmAndamento: boolean;
  prospeccaoEmAndamentoEm: Date | null;
  prospeccaoIniciadaEm: Date | null;
  contatadoEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
  eventos?: Evento[];
  previas?: Previa[];
  cobrancas?: Cobranca[];
  _count?: Record<string, number>;
}

export interface Evento {
  id: string;
  negocioId: string;
  agente: string;
  tipo: string;
  texto: string;
  externoId: string | null;
  porAgente: boolean;
  automatica: boolean;
  agenteNome: string | null;
  midia: string | null;
  midiaArquivo: string | null;
  transcricao: string | null;
  porIa: boolean;
  tokens: number | null;
  lidaEm: Date | null;
  criadoEm: Date;
  iaRespostaEstado?: string | null;
  iaRespostaAgendadaEm?: Date | null;
  iaRespostaIniciadaEm?: Date | null;
  iaRespostaTentativas?: number;
  iaRespostaErro?: string | null;
  negocio?: Negocio | null;
}

export interface Modelo {
  id: string;
  nome: string;
  slug: string;
  html: string;
  trocas: string;
  exemplo: string;
  ativo: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
  previas?: Previa[];
  _count?: Record<string, number>;
}

export interface Previa {
  id: string;
  slug: string;
  modeloId: string;
  negocioId: string;
  valores: string;
  status: string;
  visitas: number;
  vistaEm: Date | null;
  criadoEm: Date;
  expiraEm: Date;
  modelo?: Modelo;
  negocio?: Negocio;
}

export interface ItemListaNegra {
  id: string;
  termo: string;
  tipo: string;
  substituicao: string | null;
  motivo: string | null;
  ativo: boolean;
  criadoEm: Date;
}

export interface Skill {
  id: string;
  slug: string;
  nome: string;
  descricao: string;
  conteudo: string;
  referencias: string;
  ativa: boolean;
  origem: string;
  fonte: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface ChaveApi {
  id: string;
  nome: string;
  prefixo: string;
  hash: string;
  ativa: boolean;
  ultimoUsoEm: Date | null;
  chamadas: number;
  criadoEm: Date;
}

export interface Cobranca {
  id: string;
  token: string;
  titulo: string;
  descricao: string | null;
  valor: number;
  email: string | null;
  nomeCliente: string | null;
  provedor: string;
  status: string;
  externoId: string | null;
  urlPagamento: string | null;
  pixCopiaCola: string | null;
  negocioId: string | null;
  agenteNome: string | null;
  parcelasSemJuros?: number;
  pedirEnderecoEntrega?: boolean;
  criadoEm: Date;
  pagaEm: Date | null;
  expiraEm: Date;
  negocio?: Negocio | null;
}

export interface ConversaAvulsa {
  id: string;
  jid: string;
  telefone: string | null;
  nome: string | null;
  naoLidas: number;
  conversaPausada: boolean;
  ultimaEm: Date;
  criadoEm: Date;
  mensagens?: MensagemAvulsa[];
  _count?: Record<string, number>;
}

export interface MensagemAvulsa {
  id: string;
  conversaId: string;
  externoId: string | null;
  deMim: boolean;
  texto: string;
  midia: string | null;
  midiaArquivo: string | null;
  transcricao: string | null;
  automatica: boolean;
  criadoEm: Date;
  iaRespostaEstado?: string | null;
  iaRespostaAgendadaEm?: Date | null;
  iaRespostaIniciadaEm?: Date | null;
  iaRespostaTentativas?: number;
  iaRespostaErro?: string | null;
}

export interface Gasto {
  id: string;
  tipo: string;
  grupo: string;
  provedor: string;
  modelo: string | null;
  tokensEntrada: number;
  tokensSaida: number;
  segundos: number | null;
  caracteres: number | null;
  custoMicro: number;
  estimado: boolean;
  semPreco: boolean;
  negocioId: string | null;
  chaveId: string | null;
  agenteNome: string | null;
  descricao: string | null;
  criadoEm: Date;
}

export interface ModelosDados {
  usuario: Usuario;
  tokenSenha: TokenSenha;
  config: Config;
  negocio: Negocio;
  evento: Evento;
  modelo: Modelo;
  previa: Previa;
  itemListaNegra: ItemListaNegra;
  skill: Skill;
  chaveApi: ChaveApi;
  cobranca: Cobranca;
  conversaAvulsa: ConversaAvulsa;
  mensagemAvulsa: MensagemAvulsa;
  gasto: Gasto;
}

export type NomeModelo = keyof ModelosDados;
export type DocumentoModelo = ModelosDados[NomeModelo];

export type ConsultaDados = {
  where?: Record<string, unknown>;
  select?: Record<string, unknown>;
  include?: Record<string, unknown>;
  orderBy?: Record<string, unknown> | Record<string, unknown>[];
  distinct?: string[];
  skip?: number;
  take?: number;
};

export type ClienteDados = {
  [M in NomeModelo]: DelegadoDeDados<ModelosDados[M]>;
};

type MapaRelacoes<T> = T extends Usuario
  ? { tokens: { item: TokenSenha; varios: true } }
  : T extends Negocio
    ? { eventos: { item: Evento; varios: true }; previas: { item: Previa; varios: true }; cobrancas: { item: Cobranca; varios: true } }
    : T extends Evento
      ? { negocio: { item: Negocio; varios: false } }
      : T extends Modelo
        ? { previas: { item: Previa; varios: true } }
        : T extends Previa
          ? { modelo: { item: Modelo; varios: false }; negocio: { item: Negocio; varios: false } }
          : T extends Cobranca
            ? { negocio: { item: Negocio; varios: false } }
            : T extends ConversaAvulsa
              ? { mensagens: { item: MensagemAvulsa; varios: true } }
              : {};

type ResultadoSelecionado<T, S> = S extends Record<string, unknown>
  ? { [K in Extract<keyof S, keyof T>]-?: Exclude<T[K], undefined> }
  : T;

type ResultadoRelacao<T, A> = A extends { select: infer S }
  ? ResultadoSelecionado<T, S>
  : A extends { include: infer I }
    ? ResultadoIncluido<T, I>
    : T;

type CamposIncluidos<T, I extends Record<string, unknown>> = {
  [K in Extract<keyof I, keyof MapaRelacoes<T>>]: MapaRelacoes<T>[K] extends { item: infer Item; varios: infer V }
    ? V extends true
      ? ResultadoRelacao<Item, I[K]>[]
      : ResultadoRelacao<Item, I[K]> | null
    : never;
};

type ResultadoIncluido<T, I> = I extends Record<string, unknown>
  ? T & CamposIncluidos<T, I> & ("_count" extends keyof I ? { _count: Record<string, number> } : {})
  : T;

type ResultadoConsulta<T, A> = A extends { select: infer S }
  ? ResultadoSelecionado<T, S>
  : A extends { include: infer I }
    ? ResultadoIncluido<T, I>
    : T;

export interface DelegadoDeDados<T extends object> {
  findUnique<A extends ConsultaDados & { where: Record<string, unknown> }>(args: A): Promise<ResultadoConsulta<T, A> | null>;
  findUniqueOrThrow<A extends ConsultaDados & { where: Record<string, unknown> }>(args: A): Promise<ResultadoConsulta<T, A>>;
  findFirst<A extends ConsultaDados = ConsultaDados>(args?: A): Promise<ResultadoConsulta<T, A> | null>;
  findMany<A extends ConsultaDados = ConsultaDados>(args?: A): Promise<ResultadoConsulta<T, A>[]>;
  create<A extends ConsultaDados & { data: Partial<T> & Record<string, unknown> }>(args: A): Promise<ResultadoConsulta<T, A>>;
  update<A extends ConsultaDados & { where: Record<string, unknown>; data: Record<string, unknown> }>(args: A): Promise<ResultadoConsulta<T, A>>;
  updateMany(args: { where?: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
  upsert<A extends ConsultaDados & { where: Record<string, unknown>; create: Partial<T> & Record<string, unknown>; update: Record<string, unknown> }>(args: A): Promise<ResultadoConsulta<T, A>>;
  delete(args: { where: Record<string, unknown> }): Promise<T>;
  deleteMany(args: { where?: Record<string, unknown> }): Promise<{ count: number }>;
  count(args?: { where?: Record<string, unknown> }): Promise<number>;
  aggregate(args: { where?: Record<string, unknown>; _sum?: Record<string, boolean>; _avg?: Record<string, boolean>; _min?: Record<string, boolean>; _max?: Record<string, boolean>; _count?: { _all?: boolean } }): Promise<Record<string, any>>;
  groupBy<K extends string>(args: { by: K[]; where?: Record<string, unknown>; _sum?: Record<string, boolean>; _avg?: Record<string, boolean>; _min?: Record<string, boolean>; _max?: Record<string, boolean>; _count?: { _all?: boolean }; orderBy?: Record<string, unknown> | Record<string, unknown>[]; take?: number }): Promise<Array<Record<K, any> & Record<string, any>>>;
};

export type ClienteAplicacao = ClienteDados & {
  $transaction<T>(work: (tx: ClienteDados) => Promise<T>): Promise<T>;
};
