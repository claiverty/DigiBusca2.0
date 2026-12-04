import { appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const SAIDAS = ["estaticos", "backend", "sistema", "busca", "whatsapp", "voz"];
const IMAGENS = [
  { alvo: "sistema", nome: "sistema", contexto: ".", arquivo: "./Dockerfile", tag: "digibusca-nextjs-sistema", cache: "digibusca-nextjs-sistema" },
  { alvo: "busca", nome: "busca", contexto: "servicos/busca", arquivo: "servicos/busca/Dockerfile", tag: "digibusca-nextjs-busca", cache: "digibusca-nextjs-busca" },
  { alvo: "whatsapp", nome: "whatsapp", contexto: "servicos/whatsapp", arquivo: "servicos/whatsapp/Dockerfile", tag: "digibusca-nextjs-whatsapp", cache: "digibusca-nextjs-whatsapp" },
  { alvo: "voz", nome: "voz", contexto: "servicos/voz", arquivo: "servicos/voz/Dockerfile", tag: "digibusca-nextjs-voz", cache: "digibusca-nextjs-voz" },
];

function tudo() {
  return { estaticos: true, backend: true, sistema: true, busca: true, whatsapp: true, voz: true };
}

function nada() {
  return { estaticos: false, backend: false, sistema: false, busca: false, whatsapp: false, voz: false };
}

/** Classifica caminhos versionados nos alvos de build e publicação. */
export function classificarMudancas({ evento, arquivos = [], commitAnterior = "", publicarBackend = "false" }) {
  const alvos = nada();

  if (evento === "workflow_dispatch") {
    alvos.estaticos = true;
    return publicarBackend === "true" ? tudo() : alvos;
  }

  if (!["push", "pull_request"].includes(evento) || !commitAnterior || /^0+$/.test(commitAnterior)) return tudo();

  let completo = false;
  for (const arquivo of arquivos) {
    if (!arquivo) continue;

    if (arquivo.startsWith("frontend/")) {
      alvos.estaticos = true;
      alvos.sistema = true;
    } else if (
      arquivo.startsWith("backend/") ||
      ["Dockerfile", "package.json", "package-lock.json", "scripts/nextRunner.mjs", "scripts/configureWrangler.mjs"].includes(arquivo)
    ) {
      alvos.estaticos = true;
      alvos.sistema = true;
    } else if (arquivo.startsWith("cloudflare/") || ["wrangler.jsonc", "scripts/cloudflareAssets.mjs"].includes(arquivo)) {
      alvos.estaticos = true;
      alvos.sistema = true;
    } else if (arquivo === ".github/workflows/deploy.yml" || (evento === "pull_request" && arquivo.startsWith(".github/workflows/"))) {
      completo = true;
    } else if (arquivo.startsWith("servicos/busca/")) {
      alvos.busca = true;
    } else if (arquivo.startsWith("servicos/whatsapp/")) {
      alvos.whatsapp = true;
    } else if (arquivo.startsWith("servicos/voz/")) {
      alvos.voz = true;
    } else if (
      ["README.md", "AGENTS.md", "decisions.md", "firestore.indexes.json"].includes(arquivo) ||
      arquivo.startsWith("docs/") ||
      arquivo.startsWith("skills/") ||
      (arquivo.startsWith(".github/workflows/") && arquivo !== ".github/workflows/deploy.yml")
    ) {
      continue;
    } else {
      completo = true;
    }
  }

  if (completo) return tudo();
  alvos.backend = alvos.sistema || alvos.busca || alvos.whatsapp || alvos.voz;
  return alvos;
}

function main() {
  const evento = process.env.EVENTO ?? "";
  const commitAnterior = process.env.COMMIT_ANTERIOR ?? "";
  const publicarBackend = process.env.PUBLICAR_BACKEND ?? "false";
  let arquivos = [];

  if (["push", "pull_request"].includes(evento) && commitAnterior && !/^0+$/.test(commitAnterior)) {
    const sha = process.env.GITHUB_SHA;
    if (!sha) throw new Error("GITHUB_SHA não está definido para classificar as mudanças.");
    const intervalo = evento === "pull_request" ? `${commitAnterior}...${sha}` : null;
    const argumentos = intervalo
      ? ["diff", "--name-only", intervalo]
      : ["diff", "--name-only", commitAnterior, sha];
    arquivos = execFileSync("git", argumentos, { encoding: "utf8" })
      .split("\n")
      .filter(Boolean);
  }

  const alvos = classificarMudancas({ evento, arquivos, commitAnterior, publicarBackend });
  const imagensSelecionadas = IMAGENS.filter((imagem) => alvos[imagem.alvo]).map(({ alvo, ...imagem }) => imagem);
  const imagens = { include: imagensSelecionadas.length ? imagensSelecionadas : [{ nome: "nenhuma" }] };
  const saida = `${SAIDAS.map((nome) => `${nome}=${alvos[nome]}`).join("\n")}\nimagens=${JSON.stringify(imagens)}\n`;
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, saida);
  else process.stdout.write(saida);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
