#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/opt/digibusca-v2"
REPO_DIR="$APP_DIR/app"
IMAGES_FILE="$(mktemp /tmp/digibusca-images.XXXXXX.tar.gz)"
trap 'rm -f "$IMAGES_FILE"' EXIT
umask 077

if [[ ! -f "$APP_DIR/.env" ]]; then
  echo "Crie $APP_DIR/.env antes do primeiro deploy." >&2
  exit 1
fi

if [[ ! -f "/opt/digibusca/secrets/firebase-service-account.json" ]]; then
  echo "A credencial do Firebase não foi encontrada." >&2
  exit 1
fi

if [[ ! -d "$REPO_DIR/.git" ]]; then
  mkdir -p "$APP_DIR"
  git clone --branch main --single-branch \
    https://github.com/claiverty/DigiBusca2.0.git "$REPO_DIR"
else
  git -C "$REPO_DIR" fetch origin main
  git -C "$REPO_DIR" checkout main
  git -C "$REPO_DIR" reset --hard origin/main
fi

cat > "$IMAGES_FILE"
gzip -dc "$IMAGES_FILE" | docker load
docker image inspect \
  digibusca-nextjs-sistema \
  digibusca-nextjs-busca \
  digibusca-nextjs-voz >/dev/null

ln -sfn "$APP_DIR/.env" "$REPO_DIR/.env"
docker compose \
  --project-name digibusca-nextjs \
  --project-directory "$REPO_DIR" \
  --env-file "$APP_DIR/.env" \
  -f "$REPO_DIR/docker-compose.yml" \
  up --detach --no-build --wait --remove-orphans
