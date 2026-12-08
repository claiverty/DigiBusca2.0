# DigiBusca

> **Encontre negócios. Conduza conversas. Acompanhe resultados.**

O DigiBusca reúne as etapas da prospecção comercial em um só painel: da busca de negócios ao acompanhamento de leads, conversas e cobranças.

[Acessar o DigiBusca](https://digibusca.digiuptech.com.br)

## Recursos principais

| Etapa | O que você pode fazer |
| --- | --- |
| Buscar | Encontrar negócios no Google Maps pelo serviço Busca. |
| Preparar | Criar prévias de sites a partir de modelos. |
| Acompanhar | Organizar leads e conversas do WhatsApp em uma esteira. |
| Cobrar | Criar links de pagamento e acompanhar cobranças pelo Stripe. |
| Configurar | Gerenciar conexões, skills, lista negra e API para agentes. |
| Medir | Consultar custos de IA, transcrição e voz. |

## Tecnologias

Next.js 16, React 19, Supabase PostgreSQL, Firebase Authentication, Cloudflare Workers e Docker Compose. O backend e o worker da Esteira rodam na VPS; somente o servidor acessa o banco.

## Requisitos

- Node.js 22 ou superior
- Um projeto Supabase com PostgreSQL
- Um projeto Firebase para o login Google do painel

## Configuração

1. Crie o projeto Supabase. Em **Connect**, copie a URI PostgreSQL. Para uma VPS apenas com IPv4, escolha o **Session Pooler**. Guarde a URI como `SUPABASE_DATABASE_URL`; ela contém a senha do banco e não pode ser publicada.
2. Copie `.env.example` para `.env` e preencha `SUPABASE_DATABASE_URL`, `APP_SECRET` e `APP_URL`. O arquivo `.env` pode ser criado pelo assistente `npm run setup`. O DigiBusca cria a tabela e os índices no primeiro uso.
3. Crie um projeto Firebase apenas para o login Google. Configure `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS` (ou Application Default Credentials) e registre um app Web com Google habilitado. Copie `apiKey`, `projectId` e `appId` para `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` e `NEXT_PUBLIC_FIREBASE_APP_ID`. Em produção, use `digibusca.digiuptech.com.br` como `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`; o Worker encaminha `/__/auth/*` para permitir login por redirecionamento em navegadores móveis. Autorize `localhost`, `digibusca.digiuptech.com.br` e `https://digibusca.digiuptech.com.br/__/auth/handler` nas configurações do Firebase e do cliente OAuth.
4. Instale e inicie o projeto:

   ```bash
   npm install
   npm run dev
   ```

5. Abra `http://localhost:3000/criar` e crie a primeira conta. As conexões iniciais ficam em `/configurar/...`. Endereços antigos em `/instalar/...` redirecionam para o novo caminho.

### Trazer os dados atuais do Firestore

Configure temporariamente `FIREBASE_PROJECT_ID`, as credenciais do Firebase Admin SDK e `SUPABASE_DATABASE_URL` no ambiente. Pare o backend e o worker da VPS para evitar gravações durante a cópia. Rode primeiro a conferência, que só lê o Firestore:

```bash
npm run db:migrate:firestore
```

Revise as quantidades e então rode a importação:

```bash
npm run db:migrate:firestore -- --apply
```

A importação só grava em uma tabela Supabase vazia, copia os campos grandes que eram fragmentados no Firestore e mantém o banco original intacto. Depois, configure a mesma `SUPABASE_DATABASE_URL` na VPS e publique o backend. O health check confirma a conexão real com o banco; só reative a operação depois de ele responder `ok`. O deploy da VPS também faz essa importação inicial uma vez, se ainda não houver registros no Supabase. Depois do corte, o DigiBusca grava apenas no Supabase.

`--refresh` substitui todos os registros do Supabase por um novo snapshot do Firestore. Use apenas durante um corte planejado, antes de começar a gravar no Supabase; nunca em deploys de rotina.

## Acesso e credenciais

O navegador nunca recebe a URI do banco. O Next.js na VPS conecta ao Supabase com `SUPABASE_DATABASE_URL`; limite o pool com `SUPABASE_POOL_MAX` (padrão `4`). O Firebase Admin SDK segue no servidor somente para validar o ID token do login Google. Não coloque URI PostgreSQL, chave de serviço Firebase ou `APP_SECRET` no repositório nem em variáveis `NEXT_PUBLIC_*`.

## Publicação

O endereço público é `https://digibusca.digiuptech.com.br`. A Cloudflare mantém o Worker de entrada e serve os arquivos de `frontend/public/` e `frontend/.next/static/`. O Worker encaminha páginas, rotas de API e ações do painel para o Next.js na VPS HostGator. O backend e os serviços de busca, WhatsApp e voz rodam pela configuração Docker Compose existente; o PostgreSQL gerenciado fica no Supabase.

O GitHub Actions compila as imagens do backend e os arquivos estáticos. Depois, publica o backend na VPS e atualiza o Worker na Cloudflare. Cada push em `main` inicia o fluxo quando `DIGIBUSCA_DEPLOY_ENABLED=true`. A pasta de implantação da VPS fica fora do repositório e guarda o `.env`; credenciais Firebase e `APP_SECRET` não entram no Git. As imagens são compiladas no GitHub Actions para não consumir memória de build na VPS. O deploy também inicia o serviço de WhatsApp e cria um token exclusivo na VPS se estiver ausente; para concluir, vincule o aparelho em Conversas lendo o QR code exibido no DigiBusca. A marca `/opt/digibusca-v2/.firestore-migration-complete` impede que uma publicação futura repita a migração do Firestore e sobrescreva os dados novos.

Antes do primeiro deploy:

1. Na VPS, instale Docker Engine e Docker Compose. O deploy usa `/opt/digibusca-v2` e exige um `.env` com `SUPABASE_DATABASE_URL`, `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS`, `APP_SECRET`, `APP_URL=https://digibusca.digiuptech.com.br` e os tokens dos serviços Busca e voz. O deploy gera `WHATSAPP_TOKEN` na VPS se estiver ausente. A URI do banco fica só no `.env` da VPS; a credencial JSON do Firebase também fica fora do clone e é montada como somente leitura no container.
2. Configure estes **secrets** no repositório GitHub: `CLOUDFLARE_API_TOKEN` (Editor limitado ao Worker existente `digibusca`), `VPS_HOST`, `VPS_PORT`, `VPS_USER`, `VPS_SSH_PRIVATE_KEY` e `VPS_KNOWN_HOSTS`. Use uma chave dedicada para o usuário de deploy; a chave deve executar apenas o script de recebimento de imagens. Para configurar o banco na VPS pelo primeiro deploy, inclua também `SUPABASE_DATABASE_URL`; o deploy grava a URI no `.env` privado do servidor sem mostrá-la nos logs. Depois, remova esse segredo do GitHub para manter a URI apenas na VPS.
3. Configure estas **variables** do repositório: `VPS_BACKEND_ORIGIN=https://backend.digiuptech.com.br` e as quatro variáveis `NEXT_PUBLIC_FIREBASE_*` com a configuração pública do app Web. Elas são incluídas nos builds do frontend e da imagem Next.js.
4. Crie o CNAME com proxy `backend.digiuptech.com.br` apontando para `ec5fc235-6aec-4f85-967c-16daca7b2507.cfargotunnel.com`. Após o container Next.js ficar saudável, o script de deploy inclui a rota no túnel e reinicia somente o `cloudflared` se a configuração mudar. O Worker precisa de uma origem HTTPS diferente de `digibusca.digiuptech.com.br` para evitar chamar a si mesmo.
5. Depois de validar a origem, defina `DIGIBUSCA_DEPLOY_ENABLED=true`. A partir daí, cada push em `main` publica as duas partes. Sem essa variável, o fluxo apenas compila e prepara os artefatos.

### OpenClaw nas conversas do WhatsApp

O DigiBusca usa o Gateway OpenClaw existente como provedor de IA e direciona as conversas ao agente `openclaw/main` (Cristhian neste Gateway). O Gateway mantém a identidade, as instruções, as skills e a memória próprias do Cristhian; em cada chamada, o DigiBusca acrescenta as instruções do dono, as regras e as skills ativas da operação. A ficha e o histórico do lead seguem como contexto, e o agente devolve um JSON para o DigiBusca controlar o fluxo. A lista negra também é validada pelo DigiBusca depois da resposta. O WhatsApp fica sob controle do serviço Baileys do DigiBusca; o canal WhatsApp nativo do OpenClaw foi desativado e desconectado durante a migração. O container `openclaw-token` extrai somente o token do Gateway para um volume privado; o backend acessa o Gateway pela rede interna `digibusca-openclaw-agent`, sem publicar porta. Em produção, `/v1/chat/completions` precisa estar habilitado no Gateway.

Depois do deploy, confirme o teste em **Conexões → IA → OpenClaw** e salve a conexão. O deploy não ativa respostas de IA; confira o modo em **Conversas** antes de escolher rascunho ou automático.

O GitHub Actions valida a chave SSH do servidor usando `VPS_KNOWN_HOSTS` e interrompe o deploy se algum secret ou variável necessário estiver faltando.

## Organização

```text
frontend/
  next.config.ts
  tsconfig.json
  public/                arquivos públicos servidos pelo Next.js
  src/
    pages/               telas planas; cada tela tem um CSS Module homônimo
      api/                adaptador Pages Router para os endpoints HTTP
    assets/              arquivos da marca
    components/          componentes da interface
    services/            clientes das ações do painel
    styles/              tokens e estilos globais compartilhados
backend/src/
  application/           casos de uso do produto
  config/                configuração, criptografia e sessões
  data/                  Supabase PostgreSQL, arquivos e mídia
  domain/                modelos, etapas e regras de negócio
  http/                  despacho HTTP e handlers de API com nomes semânticos
    rotas.ts              mapa dos endpoints públicos
    rotas/                implementação plana dos handlers HTTP
  integrations/          WhatsApp, checkout, IA, voz e serviços externos
servicos/                Busca, WhatsApp e voz
```

## Comandos

| Comando | Uso |
| --- | --- |
| `npm run dev` | inicia o Next.js em desenvolvimento |
| `npm run build` | cria a versão de produção |
| `npm run start` | inicia a versão de produção |
| `npm run cloudflare:assets` | prepara os arquivos estáticos para o Worker |
| `npm run cloudflare:deploy` | publica o Worker manualmente com Wrangler |
| `npm run setup` | configura variáveis locais e serviços opcionais |
| `npm run tudo` | inicia o DigiBusca e os serviços instalados |
| `npm run senha` | troca a senha de uma conta pelo terminal |
| `npm run db:migrate:firestore` | confere a migração do Firestore; `-- --apply` copia os dados para o Supabase |

A busca de negócios no Google Maps, o serviço de WhatsApp por Baileys e o serviço de voz local ficam em `servicos/` e podem ser instalados separadamente pelo assistente.
