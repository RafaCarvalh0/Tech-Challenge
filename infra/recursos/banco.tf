locals {
  nome_banco    = "oficina-banco"
  usuario_banco = "oficina"
  base_banco    = "oficina"
  rotulos_banco = {
    "app.kubernetes.io/name"    = local.nome_banco
    "app.kubernetes.io/part-of" = "oficina"
  }
}

# Sem caracteres especiais para não exigir codificação na URL de conexão.
resource "random_password" "banco" {
  length  = 24
  special = false
}

resource "kubernetes_secret_v1" "credenciais_banco" {
  metadata {
    name      = "oficina-banco-credenciais"
    namespace = kubernetes_namespace_v1.oficina.metadata[0].name
    labels    = local.rotulos_banco
  }

  data = {
    POSTGRES_USER     = local.usuario_banco
    POSTGRES_PASSWORD = random_password.banco.result
    POSTGRES_DB       = local.base_banco
    URL_BANCO_DADOS   = "postgresql://${local.usuario_banco}:${random_password.banco.result}@${local.nome_banco}:5432/${local.base_banco}?schema=public&connection_limit=${var.limite_conexoes_por_replica}"
  }
}

resource "kubernetes_service_v1" "banco" {
  metadata {
    name      = local.nome_banco
    namespace = kubernetes_namespace_v1.oficina.metadata[0].name
    labels    = local.rotulos_banco
  }

  spec {
    selector = local.rotulos_banco

    port {
      name        = "postgres"
      port        = 5432
      target_port = 5432
    }
  }
}

resource "kubernetes_stateful_set_v1" "banco" {
  metadata {
    name      = local.nome_banco
    namespace = kubernetes_namespace_v1.oficina.metadata[0].name
    labels    = local.rotulos_banco
  }

  wait_for_rollout = true

  spec {
    service_name = kubernetes_service_v1.banco.metadata[0].name
    replicas     = 1

    selector {
      match_labels = local.rotulos_banco
    }

    template {
      metadata {
        labels = local.rotulos_banco
      }

      spec {
        container {
          name  = "postgres"
          image = var.imagem_banco

          port {
            name           = "postgres"
            container_port = 5432
          }

          env_from {
            secret_ref {
              name = kubernetes_secret_v1.credenciais_banco.metadata[0].name
            }
          }

          # Subpasta evita conflito com arquivos criados na raiz do volume.
          env {
            name  = "PGDATA"
            value = "/var/lib/postgresql/data/pgdata"
          }

          readiness_probe {
            exec {
              command = ["pg_isready", "-U", local.usuario_banco, "-d", local.base_banco]
            }
            period_seconds  = 5
            timeout_seconds = 3
          }

          liveness_probe {
            exec {
              command = ["pg_isready", "-U", local.usuario_banco, "-d", local.base_banco]
            }
            initial_delay_seconds = 30
            period_seconds        = 10
            timeout_seconds       = 3
          }

          resources {
            requests = {
              cpu    = "100m"
              memory = "256Mi"
            }
            limits = {
              memory = "512Mi"
            }
          }

          volume_mount {
            name       = "dados"
            mount_path = "/var/lib/postgresql/data"
          }
        }
      }
    }

    volume_claim_template {
      metadata {
        name = "dados"
      }

      spec {
        access_modes       = ["ReadWriteOnce"]
        storage_class_name = "standard"

        resources {
          requests = {
            storage = var.tamanho_volume_banco
          }
        }
      }
    }
  }
}
