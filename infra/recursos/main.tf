resource "kubernetes_namespace_v1" "oficina" {
  metadata {
    name = var.namespace
    labels = {
      "app.kubernetes.io/part-of" = "oficina"
    }
  }
}
