#!/usr/bin/env python3
"""Extrai o arquivo de imagens e, no protocolo atual, configura a URL do banco."""
import gzip
import json
import os
import shutil
import sys
import tarfile
import tempfile
from pathlib import Path


payload_path, images_path, env_path = map(Path, sys.argv[1:])


def store_connection(connection: str) -> None:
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


def extract_binary_envelope() -> bool:
    """Extrai o pacote binário sem exigir cabeçalho textual no fluxo SSH."""
    with payload_path.open("rb") as payload:
        if payload.read(2) != b"\x1f\x8b":
            return False
    try:
        with tarfile.open(payload_path, "r:gz") as archive:
            connection_entry = archive.next()
            while connection_entry is not None and connection_entry.name.startswith("._"):
                connection_entry = archive.next()
            if connection_entry is None or connection_entry.name != "supabase-database-url":
                return False
            images_entry = archive.next()
            while images_entry is not None and images_entry.name.startswith("._"):
                images_entry = archive.next()
            if images_entry is None or images_entry.name != "images.tar.gz":
                raise SystemExit("O pacote de deploy está incompleto.")
            if connection_entry.size > 4096:
                raise SystemExit("A URL do Supabase enviada ao deploy é inválida.")

            connection_file = archive.extractfile(connection_entry)
            images_file = archive.extractfile(images_entry)
            if connection_file is None or images_file is None:
                raise SystemExit("O pacote de deploy está incompleto.")

            connection = connection_file.read().decode("utf-8").strip()
            if not connection.startswith(("postgres://", "postgresql://")):
                raise SystemExit("A URL do Supabase enviada ao deploy é inválida.")

            header = images_file.read(3)
            if header != b"\x1f\x8b\x08":
                raise SystemExit("O pacote de imagens recebido não é gzip válido.")
            with images_path.open("wb") as images:
                images.write(header)
                shutil.copyfileobj(images_file, images)

            store_connection(connection)
            return True
    except (tarfile.TarError, gzip.BadGzipFile, EOFError):
        return False


if extract_binary_envelope():
    print("v2")
    raise SystemExit(0)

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

    store_connection(connection)

    with images_path.open("wb") as images:
        shutil.copyfileobj(payload, images)

print("v2")
