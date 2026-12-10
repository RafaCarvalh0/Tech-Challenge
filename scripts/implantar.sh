#!/usr/bin/env bash
# Implanta a aplicação no cluster: migração primeiro, depois API e Mailpit.
#
# Uso: scripts/implantar.sh <local|ci>
# Pré-requisitos: infra/cluster e infra/recursos aplicados, Secret oficina-segredos
# criado (scripts/criar-segredos.sh) e, no overlay local, imagens carregadas no kind.
# Variáveis: CONTEXTO_KUBE (padrão kind-oficina), TEMPO_LIMITE (segundos, padrão 180)
set -euo pipefail

overlay="${1:?uso: scripts/implantar.sh <local|ci>}"
contexto="${CONTEXTO_KUBE:-kind-oficina}"
tempo_limite="${TEMPO_LIMITE:-180}"
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
diretorio="$raiz/k8s/overlays/$overlay"

k() { kubectl --context "$contexto" -n oficina "$@"; }

diagnosticar() {
  echo
  echo "=== Falha na implantação: diagnóstico ===" >&2
  k get pods -o wide || true
  k get events --sort-by=.lastTimestamp | tail -n 30 || true
  echo "--- logs da migração" >&2
  k logs job/oficina-migracao --tail=50 || true
  echo "--- logs da API" >&2
  k logs deploy/oficina-api --tail=50 || true
}
ao_sair() {
  local codigo=$?
  if [[ $codigo -ne 0 ]]; then
    diagnosticar
  fi
  exit "$codigo"
}
trap ao_sair EXIT

esperar_migracao() {
  local inicio=$SECONDS
  while (( SECONDS - inicio < tempo_limite )); do
    if [[ "$(k get job oficina-migracao -o jsonpath='{.status.succeeded}')" == "1" ]]; then
      echo "Migração concluída."
      return 0
    fi
    if [[ "$(k get job oficina-migracao -o jsonpath='{.status.conditions[?(@.type=="Failed")].status}')" == "True" ]]; then
      echo "A migração falhou." >&2
      return 1
    fi
    sleep 3
  done
  echo "A migração não terminou em ${tempo_limite}s." >&2
  return 1
}

if [[ ! -d "$diretorio" ]]; then
  echo "Overlay inexistente: $overlay" >&2
  exit 1
fi

echo "Implantando o overlay '$overlay' em $contexto."

# Job é imutável: a versão anterior precisa sair antes de aplicar a nova.
k delete job oficina-migracao --ignore-not-found --wait=true

# 1. Só a migração, para que a API nova nunca rode sobre um esquema antigo.
kubectl --context "$contexto" apply -k "$diretorio" -l app.kubernetes.io/component=migracao
esperar_migracao

# 2. Todo o resto. O Job já aplicado aparece como "unchanged".
kubectl --context "$contexto" apply -k "$diretorio"
k rollout status deploy/oficina-email --timeout="${tempo_limite}s"
k rollout status deploy/oficina-api --timeout="${tempo_limite}s"

echo "Implantação concluída."
