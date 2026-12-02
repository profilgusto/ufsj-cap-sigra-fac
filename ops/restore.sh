#!/usr/bin/env bash
#
# restore.sh — Restaura no servidor um pacote gerado por backup.sh.
#   Requer de pé os serviços que o pacote contiver (db e/ou garage):
#     docker compose up -d db garage garage-init
#
# Uso (a partir da raiz do repositório):
#   COMPOSE="docker compose -f docker-compose.yml -f <override-de-producao>.yml" \
#     ./ops/restore.sh ops/backups/planos-backup-AAAAMMDD-HHMMSS.tar.gz
#   (FORCE=SIM pula a confirmação interativa — uso em automação/testes.)
#
# Restaura automaticamente só o que estiver presente no pacote — se o
# backup.sh que o gerou usou MODE=db/bucket/both, é isso que volta aqui,
# sem precisar informar de novo.
#
# Compatível com pacotes antigos (gerados com MinIO): a pasta minio/ do pacote
# tem o mesmo formato (árvore de chaves do bucket) e é enviada ao Garage como está.
#
# ATENÇÃO: --clean no dump APAGA e recria as tabelas do banco de destino;
# a restauração do bucket sobrescreve os objetos de mesma chave no destino.
set -euo pipefail

cd "$(dirname "$0")/.."   # raiz do repo
ARCHIVE="${1:?uso: ./ops/restore.sh <arquivo.tar.gz>}"
[ -f "$ARCHIVE" ] || { echo "ERRO: arquivo '$ARCHIVE' não encontrado." >&2; exit 1; }

[ -f .env ] && set -a && . ./.env && set +a
PGUSER="planos"; PGDB="planos"
BUCKET="${S3_BUCKET:-planos}"
COMPOSE="${COMPOSE:-docker compose}"

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
tar -xzf "$ARCHIVE" -C "$TMP"
SRC="$(find "$TMP" -maxdepth 1 -type d -name 'planos-backup-*')"
[ -d "$SRC" ] || { echo "ERRO: pacote inválido (sem pasta planos-backup-*)." >&2; exit 1; }

RESTORE_DB=false
[ -f "$SRC/postgres.sql" ] && RESTORE_DB=true
RESTORE_BUCKET=false
BUCKET_DIR=""
if [ -d "$SRC/bucket" ]; then BUCKET_DIR="$SRC/bucket"
elif [ -d "$SRC/minio" ]; then BUCKET_DIR="$SRC/minio"   # pacote legado
fi
[ -n "$BUCKET_DIR" ] && RESTORE_BUCKET=true

if [ "$RESTORE_DB" = false ] && [ "$RESTORE_BUCKET" = false ]; then
  echo "ERRO: pacote não contém nem postgres.sql nem bucket/ (minio/)." >&2
  exit 1
fi

echo "→ Conteúdo do pacote:"; sed 's/^/    /' "$SRC/MANIFEST"

if [ "$RESTORE_DB" = true ] && [ "$RESTORE_BUCKET" = true ]; then
  ALVO="o banco e o bucket"
elif [ "$RESTORE_DB" = true ]; then
  ALVO="o banco"
else
  ALVO="o bucket"
fi
if [ "${FORCE:-}" != "SIM" ]; then
  printf '\n⚠  Isso vai SOBRESCREVER %s de destino. Continuar? [digite SIM] ' "$ALVO"
  read -r ans; [ "$ans" = "SIM" ] || { echo "Abortado."; exit 1; }
fi

TOTAL=0
[ "$RESTORE_DB" = true ] && TOTAL=$((TOTAL + 1))
[ "$RESTORE_BUCKET" = true ] && TOTAL=$((TOTAL + 1))
STEP=1

if [ "$RESTORE_DB" = true ]; then
  DB_CID="$($COMPOSE ps -q db)"
  if [ -z "$DB_CID" ]; then
    echo "ERRO: container db não está de pé. Suba-o antes: $COMPOSE up -d db" >&2
    exit 1
  fi
  echo "→ [$STEP/$TOTAL] Restaurando Postgres…"
  docker exec -i "$DB_CID" psql -v ON_ERROR_STOP=1 -U "$PGUSER" -d "$PGDB" < "$SRC/postgres.sql"
  STEP=$((STEP + 1))
fi

if [ "$RESTORE_BUCKET" = true ]; then
  if [ -z "$($COMPOSE ps -q garage)" ]; then
    echo "ERRO: container garage não está de pé. Suba-o antes: $COMPOSE up -d garage garage-init" >&2
    exit 1
  fi
  echo "→ [$STEP/$TOTAL] Restaurando bucket Garage ('$BUCKET')…"
  # Garante bucket/chave/layout (idempotente) antes de gravar.
  $COMPOSE run --rm -T garage-init >/dev/null
  $COMPOSE run --rm --no-deps -T \
    --user "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "$BUCKET_DIR:/data:ro" \
    rclone copy --quiet /data "garage:$BUCKET"
fi

echo
echo "✔ Restauração concluída. Suba a aplicação:"
echo "    $COMPOSE up -d"
