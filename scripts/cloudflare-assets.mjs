#!/usr/bin/env node
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const raizFrontend = path.join(raiz, "frontend");
const origemPublica = path.join(raizFrontend, "public");
const estaticosNext = path.join(raizFrontend, ".next", "static");
const destino = path.join(raiz, "cloudflare", "assets");

await rm(destino, { recursive: true, force: true });
await mkdir(destino, { recursive: true });
await cp(origemPublica, destino, {
  recursive: true,
  filter: (arquivo) => !arquivo.startsWith(path.join(origemPublica, "uploads")),
});
await cp(estaticosNext, path.join(destino, "_next", "static"), { recursive: true });

console.log("Arquivos públicos e estáticos do Next.js preparados para a Cloudflare.");
