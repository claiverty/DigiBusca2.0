import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const deploy = readFileSync(new URL("../scripts/deploy/vps-receive-images.sh", import.meta.url), "utf8");

test("deploy de rotina não substitui o Supabase pelo snapshot antigo do Firestore", () => {
  assert.match(deploy, /\.firestore-migration-complete/);
  assert.match(deploy, /--apply-if-empty/);
  assert.doesNotMatch(deploy, /--refresh/);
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
