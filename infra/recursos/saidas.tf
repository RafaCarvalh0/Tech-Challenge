output "namespace" {
  description = "Namespace da aplicação."
  value       = kubernetes_namespace_v1.oficina.metadata[0].name
}

output "endereco_banco" {
  description = "Endereço do PostgreSQL dentro do cluster."
  value       = "${kubernetes_service_v1.banco.metadata[0].name}:5432"
}

output "secret_banco" {
  description = "Secret com URL_BANCO_DADOS, consumido pelo Job de migração e pela API."
  value       = kubernetes_secret_v1.credenciais_banco.metadata[0].name
}
