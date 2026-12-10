variable "caminho_kubeconfig" {
  description = "Arquivo kubeconfig atualizado pelo infra/cluster."
  type        = string
  default     = "~/.kube/config"
}

variable "contexto_kubeconfig" {
  description = "Contexto do cluster, igual à saída contexto_kubeconfig de infra/cluster."
  type        = string
  default     = "kind-oficina"
}

variable "namespace" {
  description = "Namespace da aplicação e do banco."
  type        = string
  default     = "oficina"
}

variable "imagem_banco" {
  description = "Imagem do PostgreSQL."
  type        = string
  default     = "postgres:17.12-alpine"
}

variable "tamanho_volume_banco" {
  description = "Tamanho do volume persistente do banco."
  type        = string
  default     = "1Gi"
}

variable "limite_conexoes_por_replica" {
  description = "connection_limit do Prisma por réplica: 6 réplicas x 5 = 30 das 100 conexões padrão do PostgreSQL."
  type        = number
  default     = 5
}
