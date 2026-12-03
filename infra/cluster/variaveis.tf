variable "nome_cluster" {
  description = "Nome do cluster kind. O contexto do kubeconfig será kind-<nome>."
  type        = string
  default     = "oficina"
}

variable "imagem_no" {
  description = "Imagem do nó do kind, fixada por digest para que local e CI usem o mesmo Kubernetes."
  type        = string
  default     = "kindest/node:v1.37.0@sha256:a1ed56cfb0e7b93589bdf97c8cd566405a265939e3620fc4f5de89adff580ae5"
}

variable "porta_host_api" {
  description = "Porta do computador que encaminha para o NodePort 30080 da API."
  type        = number
  default     = 8080
}
