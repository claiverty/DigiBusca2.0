import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const raiz = new URL("../", import.meta.url);
const ler = (arquivo) => readFileSync(new URL(arquivo, raiz), "utf8");
const deploy = ler("scripts/deploy/vps-receive-images.sh");
const packageJson = ler("package.json");
const authWeb = ler("frontend/src/services/firebaseClient.ts");
const authServidor = ler("backend/src/application/accessActions.ts");

test("deploy e dados do app não usam Firestore nem iniciam migração", () => {
  assert.doesNotMatch(deploy, /firestore|db:migrate|--refresh/i);
  assert.doesNotMatch(packageJson, /db:migrate:firestore/);
});

test("Firebase permanece configurado para autenticação Google", () => {
  assert.match(authWeb, /from "firebase\/auth"/);
  assert.match(authServidor, /from "firebase-admin\/auth"/);
  assert.doesNotMatch(`${authWeb}\n${authServidor}`, /firebase(?:-admin)?\/firestore/);
});

test("receptor executa a versão recém-baixada antes de processar o pacote", () => {
  const clonagem = deploy.indexOf("git clone --branch main");
  const atualizacao = deploy.indexOf("git -C \"$REPO_DIR\" reset --hard origin/main");
  const reexecucao = deploy.indexOf('exec /usr/bin/bash "$REPO_DIR/scripts/deploy/vps-receive-images.sh"');
  const leituraDoPacote = deploy.indexOf('PAYLOAD_FORMAT="$(python3');

  assert.ok(clonagem >= 0 && atualizacao >= 0, "o receptor deve clonar e atualizar o checkout");
  assert.ok(reexecucao > Math.max(clonagem, atualizacao), "o receptor deve reiniciar com o script atualizado");
  assert.ok(leituraDoPacote > reexecucao, "o pacote só deve ser processado pelo script atualizado");
  assert.match(deploy, /DIGIBUSCA_VPS_RECEIVER_READY=1/);
  assert.match(deploy, /DIGIBUSCA_VPS_PAYLOAD_FILE=/);
});
