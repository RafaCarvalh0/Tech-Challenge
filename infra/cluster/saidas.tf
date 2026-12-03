output "contexto_kubeconfig" {
  description = "Contexto do kubeconfig usado por infra/recursos e pelo kubectl."
  value       = "kind-${kind_cluster.oficina.name}"
}

output "endpoint" {
  description = "Endereço da API do Kubernetes."
  value       = kind_cluster.oficina.endpoint
}

output "url_api" {
  description = "Endereço da API da oficina depois de aplicados os manifestos de k8s/."
  value       = "http://localhost:${var.porta_host_api}"
}
