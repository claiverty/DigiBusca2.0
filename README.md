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

## Licença

A plataforma DigiBusca foi criada pela DigiUP. O código é proprietário e todos os direitos estão reservados por Claiverty Rodrigues; consulte [`LICENSE`](LICENSE). [LinkedIn de Claiverty](https://www.linkedin.com/in/claiverty/). Componentes de terceiros mantêm suas próprias licenças e avisos.

## Requisitos

- Node.js 24.12 ou superior
- Um projeto Supabase com PostgreSQL
- Um projeto Firebase para o login Google do painel

## Configuração

1. Crie o projeto Supabase. Em **Connect**, copie a URI PostgreSQL. Para uma VPS apenas com IPv4, escolha o **Session Pooler**. A URI contém uma senha e não pode ser publicada.
2. Copie `.env.example` para `.env` e preencha `SUPABASE_DATABASE_URL`, `APP_SECRET`, `APP_SETUP_TOKEN` e `APP_URL`. O arquivo `.env` pode ser criado pelo assistente `npm run setup`, que gera os segredos aleatórios. Em desenvolvimento local, `SUPABASE_SCHEMA_AUTO_APPLY=true` cria a tabela e os índices no primeiro uso.
3. Crie um projeto Firebase apenas para o login Google. Configure `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS` (ou Application Default Credentials) e registre um app Web com Google habilitado. Copie `apiKey`, `projectId` e `appId` para `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` e `NEXT_PUBLIC_FIREBASE_APP_ID`. Em produção, use `digibusca.digiuptech.com.br` como `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`; o Worker encaminha `/__/auth/*` para permitir login por redirecionamento em navegadores móveis. Autorize `localhost`, `digibusca.digiuptech.com.br` e `https://digibusca.digiuptech.com.br/__/auth/handler` nas configurações do Firebase e do cliente OAuth.
4. Instale e inicie o projeto:

   ```bash
   npm install
   npm run dev
   ```

5. Abra `http://localhost:3000/criar` e crie a primeira conta. Em produção, informe o valor privado de `APP_SETUP_TOKEN`; sem esse segredo, um banco vazio não permite reabrir o cadastro. As conexões iniciais ficam em `/configurar/...`. Endereços antigos em `/instalar/...` redirecionam para o novo caminho.

O DigiBusca usa o Supabase PostgreSQL para os dados do sistema. O Firebase permanece somente para autenticação com Google; o app não acessa o Firestore.

## Acesso e credenciais

O navegador nunca recebe a URI do banco. Em produção, o app usa o papel PostgreSQL `digibusca_runtime`, sem `BYPASSRLS` ou permissões para criar papéis, bancos ou tabelas; o CI aplica o schema com a credencial administrativa antes do deploy. `SUPABASE_SCHEMA_AUTO_APPLY=false` impede que o app execute migrações. A política RLS limita o papel de runtime ao espaço desta instalação. O banco admite uma conta proprietária por espaço. Todas as rotinas desta instalação usam o mesmo espaço, inclusive as que rodam sem sessão. Limite o pool com `SUPABASE_POOL_MAX` (padrão `4`). O Firebase Admin SDK segue no servidor somente para validar o ID token do login Google. Nenhuma coleção do Firestore é consultada pelo app. Não coloque URI PostgreSQL, chave de serviço Firebase, `APP_SECRET` ou `APP_SETUP_TOKEN` no repositório nem em variáveis `NEXT_PUBLIC_*`.

Falhas de integrações externas aparecem nos logs do backend como eventos JSON `integracao_http_falha`, com host, categoria, duração e, quando disponível, status HTTP ou código de rede. O log não inclui caminho, query, cabeçalhos nem corpo da chamada e limita repetições do mesmo erro a um registro por minuto.

## Publicação

O endereço público é `https://digibusca.digiuptech.com.br`. A Cloudflare mantém o Worker de entrada e serve os arquivos de `frontend/public/` e `frontend/.next/static/`. O Worker encaminha páginas, rotas de API e ações do painel para o Next.js na VPS HostGator. O backend e os serviços de busca, WhatsApp e voz rodam pela configuração Docker Compose existente; o PostgreSQL gerenciado fica no Supabase.

O GitHub Actions compila as imagens do backend e os arquivos estáticos. Depois, publica o backend na VPS e atualiza o Worker na Cloudflare. Cada push em `main` inicia o fluxo quando `DIGIBUSCA_DEPLOY_ENABLED=true`. A pasta de implantação da VPS fica fora do repositório e guarda o `.env`; credenciais Firebase e `APP_SECRET` não entram no Git. As imagens são compiladas no GitHub Actions para não consumir memória de build na VPS. O deploy também inicia o serviço de WhatsApp e cria um token exclusivo na VPS se estiver ausente; para concluir, vincule o aparelho em Conversas lendo o QR code exibido no DigiBusca. Os dados permanecem no Supabase; o deploy não importa nem sincroniza dados com Firebase.

Antes do primeiro deploy:

1. Na VPS, instale Docker Engine e Docker Compose. O deploy usa `/opt/digibusca-v2` e exige um `.env` com `SUPABASE_DATABASE_URL` do papel `digibusca_runtime`, `SUPABASE_SCHEMA_AUTO_APPLY=false`, `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS`, `APP_SECRET`, `APP_SETUP_TOKEN`, `APP_URL=https://digibusca.digiuptech.com.br` e os tokens dos serviços Busca e voz. O deploy gera `WHATSAPP_TOKEN` na VPS se estiver ausente. A credencial JSON do Firebase fica fora do clone e é montada como somente leitura no container.
2. Configure estes **secrets** no repositório GitHub: `CLOUDFLARE_API_TOKEN` (Editor limitado ao Worker existente `digibusca`), `VPS_HOST`, `VPS_PORT`, `VPS_USER`, `VPS_SSH_PRIVATE_KEY` e `VPS_KNOWN_HOSTS`. Use uma chave dedicada para o usuário de deploy; a chave deve executar apenas o script de recebimento de imagens. Configure também `SUPABASE_MIGRATION_DATABASE_URL` com a URI administrativa usada apenas pelo CI para aplicar o schema e `SUPABASE_APP_DATABASE_URL` com a URI do papel restrito `digibusca_runtime`; somente esta última é enviada à VPS.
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
| `npm run test:database-schema` | valida a migração, o login do runtime e os privilégios RLS em um Postgres local descartável `digibusca_test` |

A busca de negócios no Google Maps, o serviço de WhatsApp por Baileys e o serviço de voz local ficam em `servicos/` e podem ser instalados separadamente pelo assistente.
