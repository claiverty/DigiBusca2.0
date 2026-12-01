import dynamic from "next/dynamic";
import { useRouter } from "next/router";
import { useMemo } from "react";
import type { ComponentType } from "react";
import type { GetServerSideProps, GetServerSidePropsContext } from "next";

import { PainelLayout } from "@/components/painel-layout";
import { serializar, restaurar } from "@/lib/serializacao";


const ChavesPage = dynamic(() => import("@/pages/ChavesPage"));
const CobrancasPage = dynamic(() => import("@/pages/CobrancasPage"));
const ConexoesPage = dynamic(() => import("@/pages/ConexoesPage"));
const ContaPage = dynamic(() => import("@/pages/ContaPage"));
const CustosPage = dynamic(() => import("@/pages/CustosPage"));
const EntrarPage = dynamic(() => import("@/pages/EntrarPage"));
const EsqueciSenhaPage = dynamic(() => import("@/pages/EsqueciSenhaPage"));
const EsteiraPage = dynamic(() => import("@/pages/EsteiraPage"));
const InstalacaoPage = dynamic(() => import("@/pages/InstalacaoPage"));
const ListaNegraPage = dynamic(() => import("@/pages/ListaNegraPage"));
const NovaSkillPage = dynamic(() => import("@/pages/NovaSkillPage"));
const NovoModeloPage = dynamic(() => import("@/pages/NovoModeloPage"));
const NovoNegocioPage = dynamic(() => import("@/pages/NovoNegocioPage"));
const PagamentoPage = dynamic(() => import("@/pages/PagamentoPage"));
const PassoInstalacaoPage = dynamic(() => import("@/pages/PassoInstalacaoPage"));
const RedefinirSenhaPage = dynamic(() => import("@/pages/RedefinirSenhaPage"));
const OverviewPage = dynamic(() => import("@/pages/OverviewPage"));
const ConversasPage = dynamic(() => import("@/pages/ConversasPage"));
const NegocioPage = dynamic(() => import("@/pages/NegocioPage"));
const PreviasPage = dynamic(() => import("@/pages/PreviasPage"));
const ModeloPage = dynamic(() => import("@/pages/ModeloPage"));
const BuscaPage = dynamic(() => import("@/pages/BuscaPage"));
const SkillsPage = dynamic(() => import("@/pages/SkillsPage"));
const SkillPage = dynamic(() => import("@/pages/SkillPage"));
const TravasPage = dynamic(() => import("@/pages/TravasPage"));

type PaginaId =
  | "visao-geral"
  | "chaves"
  | "cobrancas"
  | "conexoes"
  | "conta"
  | "conversas"
  | "custos"
  | "esteira"
  | "lista-negra"
  | "negocio-novo"
  | "negocio"
  | "previas"
  | "modelo-novo"
  | "modelo"
  | "busca"
  | "skill-nova"
  | "skill"
  | "skills"
  | "travas"
  | "entrar"
  | "esqueci-senha"
  | "instalacao"
  | "passo-instalacao"
  | "pagamento"
  | "redefinir-senha";

type MapaCarregadores = Record<string, (...args: any[]) => Promise<any>>;
type Consulta = Record<string, string | string[] | undefined>;

const TELAS: Record<PaginaId, ComponentType<any>> = {
  "visao-geral": OverviewPage,
  chaves: ChavesPage,
  cobrancas: CobrancasPage,
  conexoes: ConexoesPage,
  conta: ContaPage,
  conversas: ConversasPage,
  custos: CustosPage,
  esteira: EsteiraPage,
  "lista-negra": ListaNegraPage,
  "negocio-novo": NovoNegocioPage,
  negocio: NegocioPage,
  previas: PreviasPage,
  "modelo-novo": NovoModeloPage,
  modelo: ModeloPage,
  busca: BuscaPage,
  "skill-nova": NovaSkillPage,
  skill: SkillPage,
  skills: SkillsPage,
  travas: TravasPage,
  entrar: EntrarPage,
  "esqueci-senha": EsqueciSenhaPage,
  instalacao: InstalacaoPage,
  "passo-instalacao": PassoInstalacaoPage,
  pagamento: PagamentoPage,
  "redefinir-senha": RedefinirSenhaPage,
};

const TITULOS: Record<PaginaId, string> = {
  "visao-geral": "Visão geral · DigiBusca",
  chaves: "API e chaves · DigiBusca",
  cobrancas: "Cobranças · DigiBusca",
  conexoes: "Conexões · DigiBusca",
  conta: "Conta e sistema · DigiBusca",
  conversas: "Conversas · DigiBusca",
  custos: "Custos · DigiBusca",
  esteira: "Esteira · DigiBusca",
  "lista-negra": "Lista negra · DigiBusca",
  "negocio-novo": "Cadastrar negócio · DigiBusca",
  negocio: "Negócio · DigiBusca",
  previas: "Prévias e modelos · DigiBusca",
  "modelo-novo": "Novo modelo · DigiBusca",
  modelo: "Editar modelo · DigiBusca",
  busca: "Busca · DigiBusca",
  "skill-nova": "Nova skill · DigiBusca",
  skill: "Skill · DigiBusca",
  skills: "Skills · DigiBusca",
  travas: "Travas · DigiBusca",
  entrar: "Entrar · DigiBusca",
  "esqueci-senha": "Trocar a senha · DigiBusca",
  instalacao: "Criar conta · DigiBusca",
  "passo-instalacao": "Configuração inicial · DigiBusca",
  pagamento: "Pagamento · DigiBusca",
  "redefinir-senha": "Nova senha · DigiBusca",
};

function primeiro(query: Consulta, chave: string) {
  const valor = query[chave];
  return Array.isArray(valor) ? valor[0] : valor;
}

function identificar(segmentos: string[]): { id: PaginaId; argumentos: unknown[]; protegida: boolean } | null {
  if (!segmentos.length) return { id: "visao-geral", argumentos: [], protegida: true };
  if (segmentos.length === 1) {
    const [caminho] = segmentos;
    const simples: Record<string, { id: PaginaId; protegida: boolean }> = {
      chaves: { id: "chaves", protegida: true },
      cobrancas: { id: "cobrancas", protegida: true },
      conexoes: { id: "conexoes", protegida: true },
      conta: { id: "conta", protegida: true },
      conversas: { id: "conversas", protegida: true },
      custos: { id: "custos", protegida: true },
      esteira: { id: "esteira", protegida: true },
      "lista-negra": { id: "lista-negra", protegida: true },
      previas: { id: "previas", protegida: true },
      busca: { id: "busca", protegida: true },
      skills: { id: "skills", protegida: true },
      travas: { id: "travas", protegida: true },
      entrar: { id: "entrar", protegida: false },
      esqueci: { id: "esqueci-senha", protegida: false },
      criar: { id: "instalacao", protegida: false },
    };
    const encontrada = simples[caminho];
    return encontrada ? { ...encontrada, argumentos: [] } : null;
  }
  if (segmentos[0] === "configurar" && segmentos.length === 2) return { id: "passo-instalacao", argumentos: [segmentos[1]], protegida: false };
  if (segmentos[0] === "pagar" && segmentos.length === 2) return { id: "pagamento", argumentos: [segmentos[1]], protegida: false };
  if (segmentos[0] === "redefinir" && segmentos.length === 2) return { id: "redefinir-senha", argumentos: [segmentos[1]], protegida: false };
  if (segmentos[0] === "negocios" && segmentos.length === 2) {
    if (segmentos[1] === "novo") return { id: "negocio-novo", argumentos: [], protegida: true };
    return { id: "negocio", argumentos: [segmentos[1]], protegida: true };
  }
  if (segmentos[0] === "previas" && segmentos[1] === "modelos" && segmentos.length === 3) {
    if (segmentos[2] === "novo") return { id: "modelo-novo", argumentos: [], protegida: true };
    return { id: "modelo", argumentos: [segmentos[2]], protegida: true };
  }
  if (segmentos[0] === "skills" && segmentos.length === 2) {
    if (segmentos[1] === "nova") return { id: "skill-nova", argumentos: [], protegida: true };
    return { id: "skill", argumentos: [segmentos[1]], protegida: true };
  }
  return null;
}

async function carregar(modulo: MapaCarregadores, id: PaginaId, argumentos: unknown[], query: Consulta) {
  switch (id) {
    case "visao-geral": return modulo.carregarVisaoGeral();
    case "chaves": return modulo.carregarChaves();
    case "cobrancas": return modulo.carregarCobrancas();
    case "conexoes": return modulo.carregarConexoes(primeiro(query, "g"), primeiro(query, "p"));
    case "conta": return modulo.carregarConta();
    case "conversas": return modulo.carregarConversas(query);
    case "custos": return modulo.carregarCustos(primeiro(query, "p"));
    case "esteira": return modulo.carregarEsteira(primeiro(query, "q"));
    case "lista-negra": return modulo.carregarListaNegra();
    case "negocio": return modulo.carregarNegocio(argumentos[0]);
    case "previas": return modulo.carregarPrevias();
    case "modelo": return modulo.carregarModelo(argumentos[0]);
    case "busca": return modulo.carregarBusca();
    case "skill": return modulo.carregarSkill(argumentos[0]);
    case "skills": return modulo.carregarSkills();
    case "travas": return modulo.carregarTravas();
    case "entrar": return modulo.carregarEntrar();
    case "esqueci-senha": return modulo.carregarEsqueciSenha();
    case "instalacao": return modulo.carregarInstalacao();
    case "passo-instalacao": return modulo.carregarPassoInstalacao(argumentos[0], primeiro(query, "p"));
    case "pagamento": return modulo.carregarPagamento(argumentos[0], query);
    case "redefinir-senha": return modulo.carregarRedefinirSenha(argumentos[0]);
    case "negocio-novo":
    case "modelo-novo":
    case "skill-nova": return {};
  }
}

type Props = { pagina: PaginaId; dados: unknown; painel: unknown; titulo: string };

export default function PaginaRoteada({ pagina, dados: serializados, painel: painelSerializado }: Props) {
  const router = useRouter();
  const dados = useMemo(() => restaurar(serializados) as Record<string, unknown>, [serializados]);
  const painel = useMemo(() => restaurar(painelSerializado) as any, [painelSerializado]);
  const Tela = TELAS[pagina];
  const conteudo = <Tela {...dados} />;
  const caminhoTela = router.asPath.split("?", 1)[0];
  return painel ? <PainelLayout dados={painel}><div key={caminhoTela} className="pagina-entra">{conteudo}</div></PainelLayout> : conteudo;
}

export const getServerSideProps: GetServerSideProps<Props> = async (context: GetServerSidePropsContext) => {
  const parametro = context.params?.rota;
  const segmentos = Array.isArray(parametro) ? parametro : typeof parametro === "string" ? [parametro] : [];
  if (segmentos[0] === "instalar") {
    if (segmentos.length === 1) return { redirect: { destination: "/criar", permanent: false } };
    if (segmentos.length === 2) {
      const provedor = primeiro(context.query, "p");
      const sufixo = provedor ? `?p=${encodeURIComponent(provedor)}` : "";
      return { redirect: { destination: `/configurar/${encodeURIComponent(segmentos[1])}${sufixo}`, permanent: false } };
    }
  }
  if (segmentos.length === 1 && segmentos[0] === "configurar") {
    return { redirect: { destination: "/configurar/checkout", permanent: false } };
  }
  const rota = identificar(segmentos);
  if (!rota) return { notFound: true };

  try {
    return await import("@/backend/config/request-context").then(({ withRequestContext }) =>
      withRequestContext(context.req, context.res, async () => {
        const modulo = (await import("@/backend/application/paginas")) as unknown as MapaCarregadores;
        const painel = rota.protegida ? await modulo.carregarPainel() : null;
        const dados = await carregar(modulo, rota.id, rota.argumentos, context.query);
        return {
          props: {
            pagina: rota.id,
            dados: serializar(dados),
            painel: serializar(painel),
            titulo: TITULOS[rota.id],
          },
        };
      }),
    );
  } catch (erro) {
    const problema = erro as { name?: string; destino?: string; permanente?: boolean; message?: string };
    if (problema.name === "LoginNecessario" && (problema.destino === "/entrar" || problema.destino === "/criar")) {
      return { redirect: { destination: problema.destino, permanent: false } };
    }
    if (problema.name === "RedirecionarPagina" && typeof problema.destino === "string" && problema.destino.startsWith("/")) {
      return { redirect: { destination: problema.destino, permanent: Boolean(problema.permanente) } };
    }
    if (problema.name === "PaginaNaoEncontrada") return { notFound: true };
    throw erro;
  }
};
