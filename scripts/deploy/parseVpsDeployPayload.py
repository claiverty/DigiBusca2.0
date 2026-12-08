#!/usr/bin/env python3
"""Extrai o arquivo de imagens e, no protocolo atual, configura a URL do banco."""
from pathlib import Path
import json
import os
import shutil
import sys
import tempfile


payload_path, images_path, env_path = map(Path, sys.argv[1:])
with payload_path.open("rb") as payload:
    first_line = payload.readline().rstrip(b"\r\n")
    if first_line == b"DIGIBUSCA_DEPLOY_V2":
        connection_line = payload.readline().rstrip(b"\r\n")
        # Alguns wrappers SSH consomem a primeira linha antes de encaminhar o
        # stdin ao receptor. Nesse caso, a URL passa a ser a primeira linha.
    elif first_line.startswith((b"postgres://", b"postgresql://")):
        connection_line = first_line
    else:
        with images_path.open("wb") as images:
            payload.seek(0)
            shutil.copyfileobj(payload, images)
        print("legacy")
        raise SystemExit(0)

    connection = connection_line.decode("utf-8")
    if not connection.startswith(("postgres://", "postgresql://")):
        raise SystemExit("A URL do Supabase enviada ao deploy é inválida.")

    # O segredo do GitHub pode conter uma quebra de linha final além do
    # separador do protocolo. Remova apenas CR/LF antes dos bytes do gzip.
    while True:
        position = payload.tell()
        byte = payload.read(1)
        if byte not in (b"\r", b"\n"):
            payload.seek(position)
            break

    if connection:
        lines = env_path.read_text().splitlines()
        key = "SUPABASE_DATABASE_URL"
        line = f"{key}={json.dumps(connection)}"
        indices = [index for index, current in enumerate(lines) if current.partition("=")[0].strip() == key]
        if indices:
            lines[indices[0]] = line
            for index in reversed(indices[1:]):
                del lines[index]
        else:
            lines.append(line)

        fd, temporary = tempfile.mkstemp(prefix=".env.", dir=env_path.parent)
        try:
            os.fchmod(fd, 0o600)
            with os.fdopen(fd, "w") as output:
                output.write("\n".join(lines) + "\n")
            os.replace(temporary, env_path)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)

    with images_path.open("wb") as images:
        shutil.copyfileobj(payload, images)

print("v2")
