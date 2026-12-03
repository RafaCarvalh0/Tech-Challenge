#!/usr/bin/env bash
# Cria ou atualiza o Secret oficina-segredos a partir de um arquivo .env.
# Só lê SEGREDO_JWT, USUARIO_ADMINISTRADOR e SENHA_ADMINISTRADOR; o arquivo não é executado.
#
# Uso: scripts/criar-segredos.sh <arquivo-env>
# Variáveis: CONTEXTO_KUBE (padrão kind-oficina), NAMESPACE (padrão oficina)
set -euo pipefail

arquivo_env="${1:?uso: scripts/criar-segredos.sh <arquivo-env>}"
contexto="${CONTEXTO_KUBE:-kind-oficina}"
namespace="${NAMESPACE:-oficina}"
chaves=(SEGREDO_JWT USUARIO_ADMINISTRADOR SENHA_ADMINISTRADOR)

if [[ ! -f "$arquivo_env" ]]; then
  echo "Arquivo não encontrado: $arquivo_env" >&2
  exit 1
fi

# Arquivo temporário legível só pelo usuário, apagado ao sair.
umask 077
temporario="$(mktemp)"
trap 'rm -f "$temporario"' EXIT

for chave in "${chaves[@]}"; do
  linha="$(grep -E "^${chave}=" "$arquivo_env" | tail -n 1 || true)"
  valor="${linha#*=}"
  valor="${valor%$'\r'}"
  # Remove aspas simples ou duplas em volta do valor.
  if [[ "$valor" =~ ^\"(.*)\"$ || "$valor" =~ ^\'(.*)\'$ ]]; then
    valor="${BASH_REMATCH[1]}"
  fi
  if [[ -z "$valor" ]]; then
    echo "Chave ausente ou vazia em $arquivo_env: $chave" >&2
    exit 1
  fi
  printf '%s=%s\n' "$chave" "$valor" >> "$temporario"
done

kubectl --context "$contexto" -n "$namespace" create secret generic oficina-segredos \
  --from-env-file="$temporario" --dry-run=client -o yaml \
  | kubectl --context "$contexto" -n "$namespace" apply -f -

echo "Secret oficina-segredos atualizado em $contexto/$namespace (chaves: ${chaves[*]})."
