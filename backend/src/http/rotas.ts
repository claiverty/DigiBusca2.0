import * as rotaApiHealth from "./rotas/api-health";
import * as rotaApiMidiaPorArquivo from "./rotas/api-midia-por-arquivo";
import * as rotaApiV1CobrancasPorId from "./rotas/api-v1-cobrancas-por-id";
import * as rotaApiV1Cobrancas from "./rotas/api-v1-cobrancas";
import * as rotaApiV1ConexoesPorGrupoPorProvedor from "./rotas/api-v1-conexoes-por-grupo-por-provedor";
import * as rotaApiV1ConexoesPorGrupoPorProvedorTestar from "./rotas/api-v1-conexoes-por-grupo-por-provedor-testar";
import * as rotaApiV1Conexoes from "./rotas/api-v1-conexoes";
import * as rotaApiV1ConversasAudio from "./rotas/api-v1-conversas-audio";
import * as rotaApiV1ConversasAvulsasPorIdEnviar from "./rotas/api-v1-conversas-avulsas-por-id-enviar";
import * as rotaApiV1ConversasAvulsasPorIdNegocio from "./rotas/api-v1-conversas-avulsas-por-id-negocio";
import * as rotaApiV1ConversasEnviar from "./rotas/api-v1-conversas-enviar";
import * as rotaApiV1ConversasIaEscrever from "./rotas/api-v1-conversas-ia-escrever";
import * as rotaApiV1ConversasIa from "./rotas/api-v1-conversas-ia";
import * as rotaApiV1ConversasIaSugerir from "./rotas/api-v1-conversas-ia-sugerir";
import * as rotaApiV1ConversasNovas from "./rotas/api-v1-conversas-novas";
import * as rotaApiV1ConversasRascunhosPorId from "./rotas/api-v1-conversas-rascunhos-por-id";
import * as rotaApiV1ConversasRascunhos from "./rotas/api-v1-conversas-rascunhos";
import * as rotaApiV1ConversasSituacao from "./rotas/api-v1-conversas-situacao";
import * as rotaApiV1ConversasTodas from "./rotas/api-v1-conversas-todas";
import * as rotaApiV1ConversasTranscrever from "./rotas/api-v1-conversas-transcrever";
import * as rotaApiV1ConversasTravas from "./rotas/api-v1-conversas-travas";
import * as rotaApiV1CustosPrecos from "./rotas/api-v1-custos-precos";
import * as rotaApiV1Custos from "./rotas/api-v1-custos";
import * as rotaApiV1ListaNegraPorId from "./rotas/api-v1-lista-negra-por-id";
import * as rotaApiV1ListaNegraChecar from "./rotas/api-v1-lista-negra-checar";
import * as rotaApiV1ListaNegraLimpar from "./rotas/api-v1-lista-negra-limpar";
import * as rotaApiV1ListaNegra from "./rotas/api-v1-lista-negra";
import * as rotaApiV1ModelosPorId from "./rotas/api-v1-modelos-por-id";
import * as rotaApiV1Modelos from "./rotas/api-v1-modelos";
import * as rotaApiV1NegociosPorIdEtapa from "./rotas/api-v1-negocios-por-id-etapa";
import * as rotaApiV1NegociosPorIdNotas from "./rotas/api-v1-negocios-por-id-notas";
import * as rotaApiV1NegociosPorId from "./rotas/api-v1-negocios-por-id";
import * as rotaApiV1Negocios from "./rotas/api-v1-negocios";
import * as rotaApiV1OpenapiJson from "./rotas/api-v1-openapi-json";
import * as rotaApiV1PreviasPorId from "./rotas/api-v1-previas-por-id";
import * as rotaApiV1Previas from "./rotas/api-v1-previas";
import * as rotaApiV1Rastro from "./rotas/api-v1-rastro";
import * as rotaApiV1 from "./rotas/api-v1";
import * as rotaApiV1Sistema from "./rotas/api-v1-sistema";
import * as rotaApiV1SistemaSenha from "./rotas/api-v1-sistema-senha";
import * as rotaApiV1SkillsPorSlug from "./rotas/api-v1-skills-por-slug";
import * as rotaApiV1SkillsImportar from "./rotas/api-v1-skills-importar";
import * as rotaApiV1Skills from "./rotas/api-v1-skills";
import * as rotaApiV1Travas from "./rotas/api-v1-travas";
import * as rotaApiV1VozClonar from "./rotas/api-v1-voz-clonar";
import * as rotaApiWebhooksAsaas from "./rotas/api-webhooks-asaas";
import * as rotaApiWebhooksMercadopago from "./rotas/api-webhooks-mercadopago";
import * as rotaApiWebhooksStripe from "./rotas/api-webhooks-stripe";
import * as rotaApiWhatsappBaileys from "./rotas/api-whatsapp-baileys";
import * as rotaApiWhatsappEvolution from "./rotas/api-whatsapp-evolution";
import * as rotaApiWhatsappMeta from "./rotas/api-whatsapp-meta";
import * as rotaApiWhatsappZapi from "./rotas/api-whatsapp-zapi";

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Response | Promise<Response>;

export type DefinicaoRotaApi = {
  caminho: string;
  handlers: Partial<Record<string, Handler>>;
  especificidade: number;
};


export const ROTAS_API: DefinicaoRotaApi[] = [
  { caminho: "/api/health", handlers: { GET: rotaApiHealth.GET as Handler }, especificidade: 2 },
  { caminho: "/api/midia/[arquivo]", handlers: { GET: rotaApiMidiaPorArquivo.GET as Handler }, especificidade: 2 },
  { caminho: "/api/v1/cobrancas/[id]", handlers: { GET: rotaApiV1CobrancasPorId.GET as Handler, PATCH: rotaApiV1CobrancasPorId.PATCH as Handler }, especificidade: 3 },
  { caminho: "/api/v1/cobrancas", handlers: { GET: rotaApiV1Cobrancas.GET as Handler, POST: rotaApiV1Cobrancas.POST as Handler }, especificidade: 3 },
  { caminho: "/api/v1/conexoes/[grupo]/[provedor]", handlers: { PUT: rotaApiV1ConexoesPorGrupoPorProvedor.PUT as Handler, DELETE: rotaApiV1ConexoesPorGrupoPorProvedor.DELETE as Handler }, especificidade: 3 },
  { caminho: "/api/v1/conexoes/[grupo]/[provedor]/testar", handlers: { POST: rotaApiV1ConexoesPorGrupoPorProvedorTestar.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/conexoes", handlers: { GET: rotaApiV1Conexoes.GET as Handler }, especificidade: 3 },
  { caminho: "/api/v1/conversas/audio", handlers: { POST: rotaApiV1ConversasAudio.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/conversas/avulsas/[id]/enviar", handlers: { POST: rotaApiV1ConversasAvulsasPorIdEnviar.POST as Handler }, especificidade: 5 },
  { caminho: "/api/v1/conversas/avulsas/[id]/negocio", handlers: { POST: rotaApiV1ConversasAvulsasPorIdNegocio.POST as Handler }, especificidade: 5 },
  { caminho: "/api/v1/conversas/enviar", handlers: { POST: rotaApiV1ConversasEnviar.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/conversas/ia/escrever", handlers: { POST: rotaApiV1ConversasIaEscrever.POST as Handler }, especificidade: 5 },
  { caminho: "/api/v1/conversas/ia", handlers: { GET: rotaApiV1ConversasIa.GET as Handler, PUT: rotaApiV1ConversasIa.PUT as Handler }, especificidade: 4 },
  { caminho: "/api/v1/conversas/ia/sugerir", handlers: { POST: rotaApiV1ConversasIaSugerir.POST as Handler }, especificidade: 5 },
  { caminho: "/api/v1/conversas/novas", handlers: { GET: rotaApiV1ConversasNovas.GET as Handler }, especificidade: 4 },
  { caminho: "/api/v1/conversas/rascunhos/[id]", handlers: { POST: rotaApiV1ConversasRascunhosPorId.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/conversas/rascunhos", handlers: { GET: rotaApiV1ConversasRascunhos.GET as Handler }, especificidade: 4 },
  { caminho: "/api/v1/conversas/situacao", handlers: { GET: rotaApiV1ConversasSituacao.GET as Handler }, especificidade: 4 },
  { caminho: "/api/v1/conversas/todas", handlers: { GET: rotaApiV1ConversasTodas.GET as Handler }, especificidade: 4 },
  { caminho: "/api/v1/conversas/transcrever", handlers: { POST: rotaApiV1ConversasTranscrever.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/conversas/travas", handlers: { GET: rotaApiV1ConversasTravas.GET as Handler, PUT: rotaApiV1ConversasTravas.PUT as Handler }, especificidade: 4 },
  { caminho: "/api/v1/custos/precos", handlers: { GET: rotaApiV1CustosPrecos.GET as Handler, PUT: rotaApiV1CustosPrecos.PUT as Handler }, especificidade: 4 },
  { caminho: "/api/v1/custos", handlers: { GET: rotaApiV1Custos.GET as Handler, POST: rotaApiV1Custos.POST as Handler }, especificidade: 3 },
  { caminho: "/api/v1/lista-negra/[id]", handlers: { PATCH: rotaApiV1ListaNegraPorId.PATCH as Handler, DELETE: rotaApiV1ListaNegraPorId.DELETE as Handler }, especificidade: 3 },
  { caminho: "/api/v1/lista-negra/checar", handlers: { POST: rotaApiV1ListaNegraChecar.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/lista-negra/limpar", handlers: { POST: rotaApiV1ListaNegraLimpar.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/lista-negra", handlers: { GET: rotaApiV1ListaNegra.GET as Handler, POST: rotaApiV1ListaNegra.POST as Handler }, especificidade: 3 },
  { caminho: "/api/v1/modelos/[id]", handlers: { GET: rotaApiV1ModelosPorId.GET as Handler, PATCH: rotaApiV1ModelosPorId.PATCH as Handler, DELETE: rotaApiV1ModelosPorId.DELETE as Handler }, especificidade: 3 },
  { caminho: "/api/v1/modelos", handlers: { GET: rotaApiV1Modelos.GET as Handler, POST: rotaApiV1Modelos.POST as Handler }, especificidade: 3 },
  { caminho: "/api/v1/negocios/[id]/etapa", handlers: { POST: rotaApiV1NegociosPorIdEtapa.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/negocios/[id]/notas", handlers: { POST: rotaApiV1NegociosPorIdNotas.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/negocios/[id]", handlers: { GET: rotaApiV1NegociosPorId.GET as Handler, PATCH: rotaApiV1NegociosPorId.PATCH as Handler, DELETE: rotaApiV1NegociosPorId.DELETE as Handler }, especificidade: 3 },
  { caminho: "/api/v1/negocios", handlers: { GET: rotaApiV1Negocios.GET as Handler, POST: rotaApiV1Negocios.POST as Handler }, especificidade: 3 },
  { caminho: "/api/v1/openapi.json", handlers: { GET: rotaApiV1OpenapiJson.GET as Handler }, especificidade: 3 },
  { caminho: "/api/v1/previas/[id]", handlers: { PATCH: rotaApiV1PreviasPorId.PATCH as Handler }, especificidade: 3 },
  { caminho: "/api/v1/previas", handlers: { GET: rotaApiV1Previas.GET as Handler, POST: rotaApiV1Previas.POST as Handler }, especificidade: 3 },
  { caminho: "/api/v1/rastro", handlers: { POST: rotaApiV1Rastro.POST as Handler }, especificidade: 3 },
  { caminho: "/api/v1", handlers: { GET: rotaApiV1.GET as Handler }, especificidade: 2 },
  { caminho: "/api/v1/sistema", handlers: { GET: rotaApiV1Sistema.GET as Handler, PUT: rotaApiV1Sistema.PUT as Handler }, especificidade: 3 },
  { caminho: "/api/v1/sistema/senha", handlers: { POST: rotaApiV1SistemaSenha.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/skills/[slug]", handlers: { GET: rotaApiV1SkillsPorSlug.GET as Handler, PUT: rotaApiV1SkillsPorSlug.PUT as Handler, DELETE: rotaApiV1SkillsPorSlug.DELETE as Handler }, especificidade: 3 },
  { caminho: "/api/v1/skills/importar", handlers: { POST: rotaApiV1SkillsImportar.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/skills", handlers: { GET: rotaApiV1Skills.GET as Handler, POST: rotaApiV1Skills.POST as Handler }, especificidade: 3 },
  { caminho: "/api/v1/travas", handlers: { GET: rotaApiV1Travas.GET as Handler, PUT: rotaApiV1Travas.PUT as Handler }, especificidade: 3 },
  { caminho: "/api/v1/voz/clonar", handlers: { POST: rotaApiV1VozClonar.POST as Handler }, especificidade: 4 },
  { caminho: "/api/webhooks/asaas", handlers: { POST: rotaApiWebhooksAsaas.POST as Handler }, especificidade: 3 },
  { caminho: "/api/webhooks/mercadopago", handlers: { POST: rotaApiWebhooksMercadopago.POST as Handler }, especificidade: 3 },
  { caminho: "/api/webhooks/stripe", handlers: { POST: rotaApiWebhooksStripe.POST as Handler }, especificidade: 3 },
  { caminho: "/api/whatsapp/baileys", handlers: { POST: rotaApiWhatsappBaileys.POST as Handler }, especificidade: 3 },
  { caminho: "/api/whatsapp/evolution", handlers: { POST: rotaApiWhatsappEvolution.POST as Handler }, especificidade: 3 },
  { caminho: "/api/whatsapp/meta", handlers: { GET: rotaApiWhatsappMeta.GET as Handler, POST: rotaApiWhatsappMeta.POST as Handler }, especificidade: 3 },
  { caminho: "/api/whatsapp/zapi", handlers: { POST: rotaApiWhatsappZapi.POST as Handler }, especificidade: 3 },
];
