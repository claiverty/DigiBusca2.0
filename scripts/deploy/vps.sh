#!/usr/bin/env bash
set -euo pipefail

: "${VPS_APP_DIR:?VPS_APP_DIR precisa apontar para a pasta de implantação}"

REPO_DIR="$VPS_APP_DIR/app"
REPOSITORIO="https://github.com/claiverty/DigiBusca2.0.git"

if [[ ! -f "$VPS_APP_DIR/.env" ]]; then
  echo "Crie $VPS_APP_DIR/.env com a conexão Supabase e o Firebase Authentication antes do primeiro deploy." >&2
  exit 1
fi

mkdir -p "$VPS_APP_DIR"

if [[ ! -d "$REPO_DIR/.git" ]]; then
  mkdir -p "$(dirname "$REPO_DIR")"
  git clone --branch main --single-branch "$REPOSITORIO" "$REPO_DIR"
else
  git -C "$REPO_DIR" fetch origin main
  git -C "$REPO_DIR" checkout main
  git -C "$REPO_DIR" pull --ff-only origin main
fi

ln -sfn "$VPS_APP_DIR/.env" "$REPO_DIR/.env"

docker compose \
  --project-name digibusca-nextjs \
  --project-directory "$REPO_DIR" \
  --env-file "$VPS_APP_DIR/.env" \
  -f "$REPO_DIR/docker-compose.yml" \
  up --detach --build --wait --remove-orphans
