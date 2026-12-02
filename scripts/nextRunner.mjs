#!/usr/bin/env node
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const frontendRoot = path.join(projectRoot, "frontend");
const nextCli = path.join(projectRoot, "node_modules/next/dist/bin/next");
const [command, ...args] = process.argv.slice(2);

if (!command) {
  throw new Error("Informe um comando do Next.js: dev, build, start ou typegen.");
}

loadEnvConfig(projectRoot);
process.env.DIGIBUSCA_ROOT = projectRoot;

const next = spawn(process.execPath, [nextCli, command, frontendRoot, ...args], {
  cwd: projectRoot,
  env: process.env,
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => next.kill(signal));
}

next.on("error", (error) => {
  console.error("Não foi possível iniciar o Next.js:", error);
  process.exitCode = 1;
});

next.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
