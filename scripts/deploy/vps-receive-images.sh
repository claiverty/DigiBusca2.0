#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/opt/digibusca-v2"
REPO_DIR="$APP_DIR/app"
TUNNEL_CONFIG="/opt/digibusca/ops/hostgator/cloudflared.config.example.yml"
TUNNEL_STATE_FILE="$APP_DIR/.cloudflared-config.sha256"
FIRESTORE_MIGRATION_MARKER="$APP_DIR/.firestore-migration-complete"
RECEIVER_READY="${DIGIBUSCA_VPS_RECEIVER_READY:-}"
if [[ -n "$RECEIVER_READY" ]]; then
  PAYLOAD_FILE="${DIGIBUSCA_VPS_PAYLOAD_FILE:?Arquivo temporário do pacote ausente após atualizar o receptor.}"
  IMAGES_FILE="${DIGIBUSCA_VPS_IMAGES_FILE:?Arquivo temporário das imagens ausente após atualizar o receptor.}"
else
  PAYLOAD_FILE="$(mktemp /tmp/digibusca-deploy.XXXXXX)"
  IMAGES_FILE="$(mktemp /tmp/digibusca-images.XXXXXX.tar.gz)"
fi
cleanup() {
  [[ -z "$PAYLOAD_FILE" ]] || rm -f "$PAYLOAD_FILE"
  [[ -z "$IMAGES_FILE" ]] || rm -f "$IMAGES_FILE"
}
trap cleanup EXIT
umask 077

if [[ ! -f "$APP_DIR/.env" ]]; then
  echo "Crie $APP_DIR/.env antes do primeiro deploy." >&2
  exit 1
fi

if [[ ! -f "/opt/digibusca/secrets/firebase-service-account.json" ]]; then
  echo "A credencial do Firebase Authentication não foi encontrada." >&2
  exit 1
fi

if [[ -z "$RECEIVER_READY" ]]; then
  cat > "$PAYLOAD_FILE"
fi
# Gera um token exclusivo para o serviço WhatsApp somente se ainda não existir.
python3 - "$APP_DIR/.env" <<'PY'
from pathlib import Path
import os
import secrets
import sys
import tempfile

env = Path(sys.argv[1])
lines = env.read_text().splitlines()
for index, line in enumerate(lines):
    if line.lstrip().startswith("WHATSAPP_TOKEN="):
        if line.split("=", 1)[1].strip().strip("\\\"'"):
            sys.exit(0)
        lines[index] = f"WHATSAPP_TOKEN={secrets.token_urlsafe(48)}"
        break
else:
    lines.append(f"WHATSAPP_TOKEN={secrets.token_urlsafe(48)}")

fd, temporary = tempfile.mkstemp(prefix=".env.", dir=env.parent)
try:
    with os.fdopen(fd, "w") as output:
        output.write("\n".join(lines) + "\n")
    os.replace(temporary, env)
finally:
    if os.path.exists(temporary):
        os.unlink(temporary)
PY

if [[ -z "$RECEIVER_READY" ]]; then
  if [[ ! -d "$REPO_DIR/.git" ]]; then
    mkdir -p "$APP_DIR"
    git clone --branch main --single-branch \
      https://github.com/claiverty/DigiBusca2.0.git "$REPO_DIR"
  else
    git -C "$REPO_DIR" fetch origin main
    git -C "$REPO_DIR" checkout main
    git -C "$REPO_DIR" reset --hard origin/main
  fi

  # Bash keeps running the script version it first loaded, even after git reset.
  # Re-exec the freshly checked-out receiver before parsing the package or deploying.
  export DIGIBUSCA_VPS_RECEIVER_READY=1
  export DIGIBUSCA_VPS_PAYLOAD_FILE="$PAYLOAD_FILE"
  export DIGIBUSCA_VPS_IMAGES_FILE="$IMAGES_FILE"
  exec /usr/bin/bash "$REPO_DIR/scripts/deploy/vps-receive-images.sh"
fi

PAYLOAD_FORMAT="$(python3 "$REPO_DIR/scripts/deploy/parseVpsDeployPayload.py" "$PAYLOAD_FILE" "$IMAGES_FILE" "$APP_DIR/.env")"
if [[ "$PAYLOAD_FORMAT" == "v2" ]]; then
  echo "Pacote de deploy V2 recebido."
else
  echo "Pacote de deploy legado recebido."
fi
if ! gzip -t "$IMAGES_FILE" 2>/dev/null; then
  echo "O pacote recebido não é um arquivo gzip válido; nenhuma imagem foi carregada." >&2
  exit 1
fi
gzip -dc "$IMAGES_FILE" | docker load
docker image inspect \
  digibusca-nextjs-sistema \
  digibusca-nextjs-busca \
  digibusca-nextjs-whatsapp \
  digibusca-nextjs-voz >/dev/null

ln -sfn "$APP_DIR/.env" "$REPO_DIR/.env"
compose() {
  docker compose \
    --profile whatsapp \
    --project-name digibusca-nextjs \
    --project-directory "$REPO_DIR" \
    --env-file "$APP_DIR/.env" \
    -f "$REPO_DIR/docker-compose.yml" \
    "$@"
}

if [[ "$PAYLOAD_FORMAT" == "v2" ]]; then
  RUNNING_CONTAINERS=()
  while IFS= read -r container; do
    [[ -n "$container" ]] || continue
    if [[ "$(docker inspect --format '{{.State.Running}}' "$container" 2>/dev/null || true)" == "true" ]]; then
      RUNNING_CONTAINERS+=("$container")
    fi
  done < <(compose ps -q sistema whatsapp || true)

  restore_previous_services() {
    local status=$?
    trap - EXIT
    cleanup
    for container in "${RUNNING_CONTAINERS[@]}"; do
      if docker container inspect "$container" >/dev/null 2>&1; then
        docker start "$container" >/dev/null || echo "Não foi possível reiniciar um container anterior." >&2
      fi
    done
    exit "$status"
  }
  trap restore_previous_services EXIT

  if [[ ! -f "$FIRESTORE_MIGRATION_MARKER" ]]; then
    # Importação inicial, no máximo uma vez e apenas se o Supabase estiver vazio.
    compose stop sistema whatsapp
    compose run --rm --no-deps sistema npm run db:migrate:firestore -- --apply-if-empty
    printf '%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$FIRESTORE_MIGRATION_MARKER"
  else
    echo "Migração inicial do Firestore já concluída; mantendo os dados atuais do Supabase."
  fi

  compose up --detach --no-build --wait --remove-orphans
  trap cleanup EXIT
else
  compose up --detach --no-build --wait --remove-orphans
fi

python3 - "$TUNNEL_CONFIG" <<'PY'
from pathlib import Path
import sys

config = Path(sys.argv[1])
contents = config.read_text()
route = "  - hostname: backend.digiuptech.com.br\n    service: http://digibusca-next:3000\n"
fallback = "  - service: http_status:404\n"

if route not in contents:
    if contents.count(fallback) != 1:
        raise SystemExit("Não foi possível localizar a rota final do túnel.")
    backup = config.with_suffix(config.suffix + ".before-v2")
    if not backup.exists():
        backup.write_text(contents)
    config.write_text(contents.replace(fallback, route + fallback, 1))
PY

CURRENT_TUNNEL_CONFIG_HASH="$(sha256sum "$TUNNEL_CONFIG" | cut -d' ' -f1)"
PREVIOUS_TUNNEL_CONFIG_HASH="$(cat "$TUNNEL_STATE_FILE" 2>/dev/null || true)"
if [[ "$CURRENT_TUNNEL_CONFIG_HASH" != "$PREVIOUS_TUNNEL_CONFIG_HASH" ]]; then
  docker restart digibusca-hostgator-cloudflared-1 >/dev/null
  printf '%s\n' "$CURRENT_TUNNEL_CONFIG_HASH" > "$TUNNEL_STATE_FILE"
fi

# Diagnóstico do OpenClaw sem expor valores de variáveis ou tokens nos logs do CI.
echo "=== Estado OpenClaw (sem segredos) ==="
OPENCLAW_CONTAINERS="$(docker ps -a --format '{{.Names}} {{.Image}}' | grep -i openclaw || true)"
if [[ -n "$OPENCLAW_CONTAINERS" ]]; then
  printf 'Containers OpenClaw encontrados:\n%s\n' "$OPENCLAW_CONTAINERS"
else
  echo "Nenhum container OpenClaw encontrado."
fi
if command -v openclaw >/dev/null 2>&1; then
  echo "CLI OpenClaw no host: presente"
else
  echo "CLI OpenClaw no host: ausente"
fi
docker volume ls --format '{{.Name}}' | grep -i openclaw || echo "Nenhum volume OpenClaw encontrado."
python3 - "$APP_DIR/.env" <<'PY'
from pathlib import Path
import sys

present = set()
for line in Path(sys.argv[1]).read_text().splitlines():
    key, separator, value = line.partition("=")
    if separator and value.strip().strip("\"'"):
        present.add(key.strip())
for key in ("OPENAI_API_KEY", "OPENROUTER_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"):
    print(f"{key}: {'presente' if key in present else 'ausente'}")
PY
free -m | sed -n '1,2p'
df -h "$APP_DIR" | sed -n '1,2p'
