#!/usr/bin/env bash
#
# backup.sh — Gera um pacote de migração com o estado da aplicação:
#   1) dump lógico do Postgres  (disciplinas, ofertas, professores, tokens…)
#   2) espelho do bucket S3 (Garage) — PDFs assinados, anexos, etc.
#      (PDFs preliminares/validados não são armazenados: são gerados na hora)
#
# Uso (a partir da raiz do repositório):
#   ./ops/backup.sh                 # ambos (db + bucket) — detecta o compose de dev automaticamente
#   MODE=db ./ops/backup.sh         # só o banco
#   MODE=bucket ./ops/backup.sh     # só o bucket (alias legado: MODE=minio)
#   COMPOSE="docker compose -f docker-compose.yml -f <override-de-producao>.yml" ./ops/backup.sh
#
# Resultado: ops/backups/planos-backup-AAAAMMDD-HHMMSS.tar.gz
#   MANIFEST, postgres.sql e bucket/  (pacotes antigos usavam minio/ no lugar de bucket/)
# O pacote só contém o que foi pedido em MODE — ops/restore.sh detecta
# automaticamente o que tem dentro e restaura só isso.
set -euo pipefail

cd "$(dirname "$0")/.."   # raiz do repo

# O pacote contém dados pessoais (históricos, matrículas): só o dono lê.
umask 077

MODE="${MODE:-both}"
[ "$MODE" = "minio" ] && MODE=bucket   # alias legado
case "$MODE" in
  db|bucket|both) ;;
  *) echo "ERRO: MODE inválido '$MODE' (use db, bucket ou both)." >&2; exit 1 ;;
esac

# Carrega credenciais do .env (POSTGRES_PASSWORD, S3_ACCESS_KEY/S3_SECRET_KEY).
[ -f .env ] && set -a && . ./.env && set +a

PGUSER="planos"; PGDB="planos"
BUCKET="${S3_BUCKET:-planos}"

# Comando compose: usa $COMPOSE se definido, senão o padrão de dev.
COMPOSE="${COMPOSE:-docker compose}"

DB_CID=""
if [ "$MODE" != "bucket" ]; then
  DB_CID="$($COMPOSE ps -q db)"
  [ -n "$DB_CID" ] || { echo "ERRO: container db não está de pé. Suba a stack antes do backup." >&2; exit 1; }
fi
WITH_BUCKET=false
if [ "$MODE" != "db" ]; then
  [ -n "$($COMPOSE ps -q garage)" ] || { echo "ERRO: container garage não está de pé. Suba a stack antes do backup." >&2; exit 1; }
  WITH_BUCKET=true
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="ops/backups/planos-backup-$STAMP"
mkdir -p "$OUT"

TOTAL=2
[ "$MODE" = "both" ] && TOTAL=3
STEP=1

if [ -n "$DB_CID" ]; then
  echo "→ [$STEP/$TOTAL] Dump do Postgres…"
  # --clean --if-exists: o restore recria o schema do zero de forma idempotente.
  docker exec "$DB_CID" pg_dump -U "$PGUSER" -d "$PGDB" \
    --clean --if-exists --no-owner --no-privileges > "$OUT/postgres.sql"
  STEP=$((STEP + 1))
fi

if [ "$WITH_BUCKET" = true ]; then
  echo "→ [$STEP/$TOTAL] Espelho do bucket Garage ('$BUCKET')…"
  mkdir -p "$OUT/bucket"
  # rclone roda na rede do compose; as credenciais vêm do próprio compose (S3_*).
  $COMPOSE run --rm --no-deps -T \
    --user "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "$PWD/$OUT/bucket:/data" \
    rclone sync --quiet "garage:$BUCKET" /data
  STEP=$((STEP + 1))
fi

echo "→ [$STEP/$TOTAL] Empacotando…"
{
  echo "$STAMP"
  echo "modo           $MODE"
  [ -f "$OUT/postgres.sql" ] && echo "postgres.sql   $(wc -c < "$OUT/postgres.sql") bytes"
  [ -d "$OUT/bucket" ] && echo "bucket objetos $(find "$OUT/bucket" -type f | wc -l | tr -d ' ')"
} > "$OUT/MANIFEST"

tar -czf "$OUT.tar.gz" -C ops/backups "planos-backup-$STAMP"
rm -rf "$OUT"
chmod 600 "$OUT.tar.gz"

echo
echo "✔ Backup pronto: $OUT.tar.gz"
echo "  modo: $MODE"
cat >&2 <<EOF

Próximo passo:
  scp $OUT.tar.gz  usuario@servidor:/caminho/do/repo/ops/backups/
  # no servidor:
  ./ops/restore.sh ops/backups/planos-backup-$STAMP.tar.gz
EOF
