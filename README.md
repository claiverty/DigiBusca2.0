# DigiBusca

> **Encontre oportunidades. Organize a prospecção. Conduza conversas.**

O DigiBusca é uma plataforma de prospecção e relacionamento comercial. Ela reúne busca de negócios, gestão de leads, abordagem pelo WhatsApp, atendimento com IA ou equipe, prévias de sites e cobrança em um só painel.

Cada instalação configura seus próprios provedores, chaves e serviços em **Conexões**. A plataforma não depende de um gateway de IA, agente, número de WhatsApp ou provedor de pagamento específico.

A [instância pública do DigiBusca](https://digibusca.digiuptech.com.br) é uma implantação do produto. Outros ambientes podem usar seu próprio domínio e suas próprias integrações.

## O que a plataforma faz

| Área | Recursos |
| --- | --- |
| Busca | Localiza negócios no Google Maps pelo serviço de busca e aplica filtros da operação. |
| Esteira | Organiza leads por etapa, incluindo validação, prospecção, resposta e descarte. |
| Prospecção | Agenda a primeira abordagem dos leads validados e respeita horários, limites e travas configurados. |
| Conversas | Centraliza conversas do WhatsApp, histórico, respostas automáticas, rascunhos e transferência para atendimento humano. |
| IA | Usa o provedor configurado para criar abordagens e responder mantendo o contexto da conversa. |
| Prévias | Cria prévias de sites a partir de modelos. |
| Cobranças | Gera links e acompanha pagamentos pelo checkout conectado. |
| Operação | Gerencia skills, lista negra, conexões, custos e API para agentes. |

## Integrações configuráveis

Os provedores disponíveis podem ser conectados e escolhidos em **Conexões**. Cada serviço pode exigir conta, chave ou instalação própria.

| Uso | Opções disponíveis |
| --- | --- |
| IA | Anthropic Claude, OpenAI, Google Gemini, xAI Grok, DeepSeek, OpenRouter, APIs compatíveis com OpenAI e Gateway OpenClaw. |
| WhatsApp | Baileys, Evolution API, API oficial da Meta e Z-API. |
| Busca | Serviço próprio com Chromium para consultar o Google Maps. |
| Pagamentos | Mercado Pago, Stripe, Asaas e Pix direto com confirmação manual. |
| E-mail | Resend. |
| Transcrição | Groq/Whisper, OpenAI, ElevenLabs Scribe, Deepgram e servidor compatível com Whisper. |
| Voz | Serviço local, ElevenLabs e OpenAI. |
| Login | Firebase Authentication com Google. |

Conectar um provedor de IA não conecta o WhatsApp por ele. O DigiBusca controla a operação e usa separadamente a conexão de IA e o serviço de WhatsApp escolhidos.

## Arquitetura

- **Interface e API:** Next.js e React.
- **Dados:** Supabase PostgreSQL; o navegador não recebe a URI do banco.
- **Login:** Firebase Authentication.
- **Serviços opcionais:** busca, WhatsApp e voz podem rodar como processos ou containers separados.
- **Publicação:** Docker Compose e GitHub Actions; o workflow também pode publicar os arquivos estáticos e o Worker na Cloudflare.

A arquitetura atual organiza cada instalação em um workspace com uma conta proprietária. O papel de runtime é limitado por RLS a esse workspace; este repositório ainda não oferece gestão multi-tenant de organizações independentes.

## Desenvolvimento local

### Requisitos

- Node.js 24.12 ou superior.
- Projeto Supabase com PostgreSQL.
- Projeto Firebase Authentication com login Google.
- Docker, se for executar também os serviços auxiliares ou o teste local de schema.

### Configurar e iniciar

1. Copie `.env.example` para `.env` ou execute `npm run setup` para criar a configuração local e gerar segredos.
2. Preencha a URI do Supabase, a configuração do Firebase e os segredos da aplicação descritos no `.env.example`. Não publique `.env` nem valores secretos.
3. Instale as dependências e inicie o painel:

   ~~~bash
   npm install
   npm run dev
   ~~~

4. Acesse http://localhost:3000/criar para criar a primeira conta. Em um banco vazio, informe `APP_SETUP_TOKEN`. Depois, conecte os provedores usados pela operação em **Conexões**.

Em desenvolvimento, `SUPABASE_SCHEMA_AUTO_APPLY=true` permite criar o schema automaticamente. Em produção, o CI aplica as migrações com credencial administrativa e a aplicação usa o papel restrito `digibusca_runtime`.

## Segurança e credenciais

- Guarde segredos no ambiente do servidor ou no cofre de secrets do CI; nunca em arquivos versionados ou variáveis `NEXT_PUBLIC_*`.
- O papel PostgreSQL de runtime não tem `BYPASSRLS` nem permissão para criar papéis, bancos ou tabelas.
- RLS limita o acesso do runtime ao workspace da instalação. As rotinas do servidor usam esse mesmo workspace.
- O Firebase é usado para autenticação; o app não consulta Firestore.
- Falhas de integrações externas são registradas como eventos JSON sem caminho, query, cabeçalhos ou corpo da requisição. Registros repetidos do mesmo host e erro são limitados.

## Publicação

O workflow de `.github/workflows/deploy.yml` compila e valida o projeto. Para habilitar a publicação automática, configure o destino e os secrets/variables de GitHub Actions para sua infraestrutura, incluindo conexão Supabase, acesso SSH à VPS, origem HTTPS do backend e token Cloudflare quando o Worker for usado. Só então defina `DIGIBUSCA_DEPLOY_ENABLED=true`.

A configuração do domínio, do túnel e dos containers deve corresponder ao ambiente de destino. Use `.env.example`, `docker-compose.yml` e o workflow como referência; não copie valores privados de uma instalação para outra.

## Comandos

| Comando | Uso |
| --- | --- |
| `npm run dev` | inicia o painel em desenvolvimento |
| `npm run build` | cria o build de produção |
| `npm run start` | inicia o build de produção |
| `npm test` | executa os testes automatizados |
| `npm run typecheck` | verifica os tipos do frontend |
| `npm run test:database-schema` | valida migrações, conexão do runtime e RLS em um Postgres local descartável |
| `npm run cloudflare:assets` | prepara os arquivos estáticos para o Worker |
| `npm run cloudflare:deploy` | publica o Worker manualmente com Wrangler |
| `npm run setup` | prepara a configuração local |
| `npm run tudo` | inicia a aplicação e serviços configurados |
| `npm run senha` | troca a senha de uma conta pelo terminal |

## Estrutura

~~~text
frontend/                 interface Next.js e arquivos públicos
backend/src/application/  casos de uso da plataforma
backend/src/config/       configuração, segredos e sessões
backend/src/data/          persistência PostgreSQL e arquivos
backend/src/domain/        modelos e regras de negócio
backend/src/http/          endpoints e integração com o frontend
backend/src/integrations/  conexões com provedores externos
servicos/                  busca, WhatsApp e voz
~~~

## Licença e autoria

A plataforma DigiBusca foi criada pela DigiUP. O código é proprietário e todos os direitos estão reservados por Claiverty Rodrigues; consulte [LICENSE](LICENSE). [LinkedIn de Claiverty](https://www.linkedin.com/in/claiverty/). Componentes de terceiros mantêm suas próprias licenças e avisos.
