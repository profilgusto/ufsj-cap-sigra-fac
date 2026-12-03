#!/bin/sh
# Bootstrap idempotente do Garage: layout, bucket e chave de acesso da app.
# Roda no namespace de rede do container "garage" (network_mode: service:garage),
# então o CLI alcança o RPC em 127.0.0.1:3901.
set -eu

G="/garage -c /etc/garage.toml"
BUCKET="${S3_BUCKET:-planos}"
KEY_NAME="planos-app"

: "${S3_ACCESS_KEY:?S3_ACCESS_KEY não definido (formato GK + 24 hex)}"
: "${S3_SECRET_KEY:?S3_SECRET_KEY não definido (64 hex)}"

if [ "${FAC_PRODUCAO:-}" = "true" ]; then
  case "$GARAGE_RPC_SECRET:$GARAGE_ADMIN_TOKEN:$S3_SECRET_KEY" in
    0000000000000000000000000000000000000000000000000000000000000001:*|*:planos-admin-dev:*|*:0000000000000000000000000000000000000000000000000000000000000002)
      echo "ERRO: GARAGE_RPC_SECRET/GARAGE_ADMIN_TOKEN/S3_SECRET_KEY estão com o valor padrão de dev. Gere valores próprios no .env." >&2
      exit 1 ;;
  esac
fi

echo "→ aguardando o Garage…"
i=0
until $G status >/dev/null 2>&1; do
  i=$((i + 1)); [ "$i" -le 60 ] || { echo "ERRO: Garage não respondeu." >&2; exit 1; }
  sleep 1
done

# 1. Layout (um nó, uma zona). Só aplica se o nó ainda não tem papel.
if $G status | grep -q "NO ROLE ASSIGNED"; then
  NODE_ID="$($G node id -q | cut -d@ -f1)"
  echo "→ atribuindo layout ao nó $NODE_ID…"
  $G layout assign -z dc1 -c 1G "$NODE_ID"
  # Versão do layout = atual + 1 (o `layout show` informa a próxima).
  VERSION="$($G layout show | sed -n 's/.*--version[ =]\([0-9][0-9]*\).*/\1/p' | tail -1)"
  $G layout apply --version "${VERSION:-1}"
fi

# 2. Bucket.
$G bucket info "$BUCKET" >/dev/null 2>&1 || { echo "→ criando bucket $BUCKET…"; $G bucket create "$BUCKET"; }

# 3. Chave de acesso fixa (a mesma que a app usa em S3_ACCESS_KEY/S3_SECRET_KEY).
$G key info "$KEY_NAME" >/dev/null 2>&1 || {
  echo "→ importando chave $KEY_NAME…"
  $G key import --yes -n "$KEY_NAME" "$S3_ACCESS_KEY" "$S3_SECRET_KEY"
}

# 4. Permissões (idempotente).
$G bucket allow --read --write --owner "$BUCKET" --key "$KEY_NAME"

echo "✔ Garage pronto (bucket '$BUCKET')."
