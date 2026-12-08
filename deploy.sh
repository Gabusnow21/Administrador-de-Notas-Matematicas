#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "Error: no se encontró .env"
  echo "Copia .env.example a .env y ajusta los valores de este entorno."
  exit 1
fi

echo "Deteniendo contenedores"
docker compose --env-file .env down

echo "Construyendo y levantando contenedores"
docker compose --env-file .env up -d --build

echo "Despliegue correcto"
