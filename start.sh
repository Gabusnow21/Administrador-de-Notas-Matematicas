#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "Error: No se encontro el archivo .env"
  echo "Copia .env.example a .env y ajusta los valores."
  exit 1
fi

COMPOSE_FILE="docker-compose.local.yml"

echo "Deteniendo contenedores existentes..."
docker compose -f "$COMPOSE_FILE" --env-file .env down

echo "Levantando servicios..."
docker compose -f "$COMPOSE_FILE" --env-file .env up -d --build

echo "Estado de los contenedores:"
docker compose -f "$COMPOSE_FILE" --env-file .env ps
