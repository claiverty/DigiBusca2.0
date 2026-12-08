#!/usr/bin/env bash
set -euo pipefail

readonly RECEIVER="/opt/digibusca-v2/app/scripts/deploy/vps-receive-images.sh"

if [[ ! -f "$RECEIVER" ]]; then
  echo "O receptor do deploy não foi encontrado: $RECEIVER" >&2
  exit 1
fi

exec /usr/bin/bash "$RECEIVER"
