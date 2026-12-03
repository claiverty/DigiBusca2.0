# DigiBusca

O DigiBusca organiza a prospecção em um painel Next.js: encontra negócios, prepara prévias, acompanha conversas, registra cobranças e oferece uma API para agentes.

A interface usa o Design System da DigiBusca, com uma identidade em preto e branco. A organização do código foi dividida em módulos, mantendo o Next.js e as funcionalidades existentes. O banco de dados do aplicativo é Cloud Firestore, acessado exclusivamente pelo servidor com Firebase Admin SDK.

## Requisitos

- Node.js 22 ou superior
- Um projeto Firebase com Cloud Firestore habilitado
- Uma identidade de servidor autorizada a acessar o Firestore

## Configuração

1. Crie um projeto Firebase e habilite o Cloud Firestore em modo nativo.
2. Configure as credenciais do Firebase Admin SDK. Em desenvolvimento, use Application Default Credentials ou defina `GOOGLE_APPLICATION_CREDENTIALS` com o caminho de um arquivo de serviço guardado fora deste repositório. Em produção, prefira a identidade gerenciada da plataforma.
3. Copie `.env.example` para `.env` e preencha `FIREBASE_PROJECT_ID`, `APP_SECRET` e `APP_URL`. O arquivo `.env` pode ser criado pelo assistente `npm run setup`.
4. Registre um app Web no projeto Firebase e habilite Google em **Authentication → Sign-in method**. Copie o `apiKey`, `projectId` e `appId` do app Web para `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` e `NEXT_PUBLIC_FIREBASE_APP_ID`. Em produção, use `digibusca.digiuptech.com.br` como `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`; o Worker encaminha `/__/auth/*` para o domínio Firebase do projeto para permitir login por redirecionamento em navegadores móveis. Adicione `localhost` e `digibusca.digiuptech.com.br` em **Authentication → Settings → Authorized domains** e autorize `https://digibusca.digiuptech.com.br/__/auth/handler` no cliente OAuth web usado pelo provedor Google.
5. Instale e inicie o projeto:

   ```bash
   npm install
   npm run dev
   ```

6. Abra `http://localhost:3000/criar` e crie a primeira conta. As conexões iniciais ficam em `/configurar/...`. Endereços antigos em `/instalar/...` redirecionam para o novo caminho.

O Firestore começa vazio; as coleções surgem quando o DigiBusca grava os primeiros registros. Não há importação de dados do banco anterior. O projeto não precisa executar scripts de criação de tabelas.

Para ambiente local, o Firestore Emulator pode ser selecionado com `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`.

## Credenciais e acesso ao Firestore

O Admin SDK é usado somente em código de servidor e autentica com Application Default Credentials. Não coloque arquivos de chave de serviço nem `APP_SECRET` no repositório ou em variáveis `NEXT_PUBLIC_*`. A configuração do app Web Firebase em `NEXT_PUBLIC_*` é pública e serve apenas para inicializar o SDK de autenticação no navegador; o servidor valida o ID token com o Admin SDK antes de criar uma sessão do DigiBusca.

As regras em `firestore.rules` negam acesso direto pelo cliente. As rotas e ações do Next.js acessam o Firestore com a identidade do servidor. Depois de selecionar o projeto Firebase, instale o Firebase CLI e publique as regras e os índices com:

```bash
firebase deploy --only firestore
```

## Publicação

O endereço público é `https://digibusca.digiuptech.com.br`. A Cloudflare mantém o Worker de entrada e serve os arquivos de `frontend/public/` e `frontend/.next/static/`. O Worker encaminha páginas, rotas de API e ações do painel para o Next.js na VPS HostGator. O backend e os serviços de busca, WhatsApp e voz rodam juntos pela configuração Docker Compose existente; o Firestore continua sendo o banco remoto.

O GitHub Actions compila as imagens do backend e os arquivos estáticos. Depois, publica o backend na VPS e atualiza o Worker na Cloudflare. Cada push em `main` inicia o fluxo quando `DIGIBUSCA_DEPLOY_ENABLED=true`. A pasta de implantação da VPS fica fora do repositório e guarda o `.env`; credenciais Firebase e `APP_SECRET` não entram no Git. As imagens são compiladas no GitHub Actions para não consumir memória de build na VPS. O deploy também inicia o serviço de WhatsApp e cria um token exclusivo na VPS se estiver ausente; para concluir, vincule o aparelho em Conversas lendo o QR code exibido no DigiBusca.

Antes do primeiro deploy:

1. Na VPS, instale Docker Engine e Docker Compose. O deploy usa `/opt/digibusca-v2` e exige um `.env` com `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS`, `APP_SECRET`, `APP_URL=https://digibusca.digiuptech.com.br` e os tokens dos serviços Busca e voz. O deploy gera `WHATSAPP_TOKEN` na VPS se estiver ausente. A credencial JSON do Firebase fica fora do clone e é montada como somente leitura no container.
2. Configure estes **secrets** no repositório GitHub: `CLOUDFLARE_API_TOKEN` (Editor limitado ao Worker existente `digibusca`), `VPS_HOST`, `VPS_PORT`, `VPS_USER`, `VPS_SSH_PRIVATE_KEY` e `VPS_KNOWN_HOSTS`. Use uma chave dedicada para o usuário de deploy; a chave deve executar apenas o script de recebimento de imagens.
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
  data/                  Firestore, arquivos e mídia
  domain/                modelos, etapas e regras de negócio
  http/                  despacho HTTP e handlers de API com nomes semânticos
    rotas.ts              mapa dos endpoints públicos
    rotas/                implementação plana dos handlers HTTP
  integrations/          WhatsApp, checkout, IA, voz e serviços externos
servicos/                Busca, WhatsApp e voz
```

O mascote de lupa usa o SVG fornecido para o projeto, embutido no componente da interface para permitir o movimento dos olhos. O movimento acompanha apenas o cursor, a lupa permanece imóvel, a piscada original é preservada, telas sensíveis ao toque mantêm os olhos centralizados e `prefers-reduced-motion` deixa o logo estático.

## Módulos disponíveis

- Visão geral, esteira e busca de negócios no Google Maps pelo serviço Busca
- Prévias de sites e modelos HTML
- Conversas e integrações de WhatsApp
- Checkout, cobranças e webhooks
- Skills, lista negra e API para agentes
- Custos de IA, transcrição e voz
- Conta, usuários, sessões e troca de senha

O WhatsApp do DigiBusca usa Baileys. Selecione OpenClaw em **Conexões → IA** e use `openclaw/main`, o ID do agente Cristhian. O envio de mensagens continua passando pelo DigiBusca, e o endpoint do Gateway permanece na rede privada. O token do Gateway equivale a acesso de operador, então mantenha o serviço privado.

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

A busca de negócios no Google Maps, o serviço de WhatsApp por Baileys e o serviço de voz local ficam em `servicos/` e podem ser instalados separadamente pelo assistente.
