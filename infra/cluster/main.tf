resource "kind_cluster" "oficina" {
  name           = var.nome_cluster
  node_image     = var.imagem_no
  wait_for_ready = true

  kind_config {
    kind        = "Cluster"
    api_version = "kind.x-k8s.io/v1alpha4"

    node {
      role = "control-plane"

      # NodePort da API (Service oficina-api) exposto só na própria máquina.
      extra_port_mappings {
        container_port = 30080
        host_port      = var.porta_host_api
        listen_address = "127.0.0.1"
        protocol       = "TCP"
      }
    }
  }
}
