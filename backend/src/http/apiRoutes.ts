import * as rotaApiHealth from "./routes/healthRoute";
import * as rotaApiMidiaPorArquivo from "./routes/mediaByFileRoute";
import * as rotaApiV1CobrancasPorId from "./routes/billingByIdRoute";
import * as rotaApiV1Cobrancas from "./routes/billingRoute";
import * as rotaApiV1ConexoesPorGrupoPorProvedor from "./routes/connectionProviderRoute";
import * as rotaApiV1ConexoesPorGrupoPorProvedorTestar from "./routes/testConnectionRoute";
import * as rotaApiV1Conexoes from "./routes/connectionsRoute";
import * as rotaApiV1ConversasAudio from "./routes/conversationAudioRoute";
import * as rotaApiV1ConversasAvulsasPorIdEnviar from "./routes/sendStandaloneConversationRoute";
import * as rotaApiV1ConversasAvulsasPorIdNegocio from "./routes/convertConversationRoute";
import * as rotaApiV1ConversasEnviar from "./routes/sendConversationRoute";
import * as rotaApiV1ConversasIaEscrever from "./routes/writeAIReplyRoute";
import * as rotaApiV1ConversasIa from "./routes/conversationAISettingsRoute";
import * as rotaApiV1ConversasIaSugerir from "./routes/suggestAIReplyRoute";
import * as rotaApiV1ConversasNovas from "./routes/newConversationsRoute";
import * as rotaApiV1ConversasRascunhosPorId from "./routes/conversationDraftByIdRoute";
import * as rotaApiV1ConversasRascunhos from "./routes/conversationDraftsRoute";
import * as rotaApiV1ConversasSituacao from "./routes/conversationStatusRoute";
import * as rotaApiV1ConversasTodas from "./routes/allConversationsRoute";
import * as rotaApiV1ConversasTranscrever from "./routes/transcribeConversationRoute";
import * as rotaApiV1ConversasTravas from "./routes/conversationGuardsRoute";
import * as rotaApiV1CustosPrecos from "./routes/costRatesRoute";
import * as rotaApiV1Custos from "./routes/costsRoute";
import * as rotaApiV1ListaNegraPorId from "./routes/blacklistEntryRoute";
import * as rotaApiV1ListaNegraChecar from "./routes/checkBlacklistRoute";
import * as rotaApiV1ListaNegraLimpar from "./routes/cleanBlacklistRoute";
import * as rotaApiV1ListaNegra from "./routes/blacklistRoute";
import * as rotaApiV1ModelosPorId from "./routes/modelByIdRoute";
import * as rotaApiV1Modelos from "./routes/modelsRoute";
import * as rotaApiV1NegociosPorIdEtapa from "./routes/updateBusinessStageRoute";
import * as rotaApiV1NegociosPorIdNotas from "./routes/addBusinessNoteRoute";
import * as rotaApiV1NegociosPorId from "./routes/businessByIdRoute";
import * as rotaApiV1Negocios from "./routes/businessesRoute";
import * as rotaApiV1OpenapiJson from "./routes/openApiDocumentRoute";
import * as rotaApiV1PreviasPorId from "./routes/previewByIdRoute";
import * as rotaApiV1Previas from "./routes/previewsRoute";
import * as rotaApiV1Busca from "./routes/leadSearchRoute";
import * as rotaApiV1 from "./routes/apiIndexRoute";
import * as rotaApiV1Sistema from "./routes/systemSettingsRoute";
import * as rotaApiV1SistemaSenha from "./routes/systemPasswordRoute";
import * as rotaApiV1SkillsPorSlug from "./routes/skillBySlugRoute";
import * as rotaApiV1SkillsImportar from "./routes/importSkillsRoute";
import * as rotaApiV1Skills from "./routes/skillsRoute";
import * as rotaApiV1Travas from "./routes/guardsRoute";
import * as rotaApiV1VozClonar from "./routes/cloneVoiceRoute";
import * as rotaApiWebhooksAsaas from "./routes/asaasWebhookRoute";
import * as rotaApiWebhooksInfinitePay from "./routes/infinitePayWebhookRoute";
import * as rotaApiWebhooksMercadopago from "./routes/mercadoPagoWebhookRoute";
import * as rotaApiWebhooksStripe from "./routes/stripeWebhookRoute";
import * as rotaApiWhatsappBaileys from "./routes/baileysWebhookRoute";
import * as rotaApiWhatsappEvolution from "./routes/evolutionWebhookRoute";
import * as rotaApiWhatsappMeta from "./routes/metaWebhookRoute";
import * as rotaApiWhatsappZapi from "./routes/zApiWebhookRoute";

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
  { caminho: "/api/v1/busca", handlers: { POST: rotaApiV1Busca.POST as Handler }, especificidade: 3 },
  { caminho: "/api/v1", handlers: { GET: rotaApiV1.GET as Handler }, especificidade: 2 },
  { caminho: "/api/v1/sistema", handlers: { GET: rotaApiV1Sistema.GET as Handler, PUT: rotaApiV1Sistema.PUT as Handler }, especificidade: 3 },
  { caminho: "/api/v1/sistema/senha", handlers: { POST: rotaApiV1SistemaSenha.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/skills/[slug]", handlers: { GET: rotaApiV1SkillsPorSlug.GET as Handler, PUT: rotaApiV1SkillsPorSlug.PUT as Handler, DELETE: rotaApiV1SkillsPorSlug.DELETE as Handler }, especificidade: 3 },
  { caminho: "/api/v1/skills/importar", handlers: { POST: rotaApiV1SkillsImportar.POST as Handler }, especificidade: 4 },
  { caminho: "/api/v1/skills", handlers: { GET: rotaApiV1Skills.GET as Handler, POST: rotaApiV1Skills.POST as Handler }, especificidade: 3 },
  { caminho: "/api/v1/travas", handlers: { GET: rotaApiV1Travas.GET as Handler, PUT: rotaApiV1Travas.PUT as Handler }, especificidade: 3 },
  { caminho: "/api/v1/voz/clonar", handlers: { POST: rotaApiV1VozClonar.POST as Handler }, especificidade: 4 },
  { caminho: "/api/webhooks/asaas", handlers: { POST: rotaApiWebhooksAsaas.POST as Handler }, especificidade: 3 },
  { caminho: "/api/webhooks/infinitepay", handlers: { POST: rotaApiWebhooksInfinitePay.POST as Handler }, especificidade: 3 },
  { caminho: "/api/webhooks/mercadopago", handlers: { POST: rotaApiWebhooksMercadopago.POST as Handler }, especificidade: 3 },
  { caminho: "/api/webhooks/stripe", handlers: { POST: rotaApiWebhooksStripe.POST as Handler }, especificidade: 3 },
  { caminho: "/api/whatsapp/baileys", handlers: { POST: rotaApiWhatsappBaileys.POST as Handler }, especificidade: 3 },
  { caminho: "/api/whatsapp/evolution", handlers: { POST: rotaApiWhatsappEvolution.POST as Handler }, especificidade: 3 },
  { caminho: "/api/whatsapp/meta", handlers: { GET: rotaApiWhatsappMeta.GET as Handler, POST: rotaApiWhatsappMeta.POST as Handler }, especificidade: 3 },
  { caminho: "/api/whatsapp/zapi", handlers: { POST: rotaApiWhatsappZapi.POST as Handler }, especificidade: 3 },
];
