# Fonte das métricas de CPU e memória usadas pelo HPA e por `kubectl top`.
resource "helm_release" "metrics_server" {
  name       = "metrics-server"
  repository = "https://kubernetes-sigs.github.io/metrics-server/"
  chart      = "metrics-server"
  version    = "3.14.0"
  namespace  = "kube-system"

  # O kubelet do kind usa certificado autoassinado.
  values = [yamlencode({
    args = ["--kubelet-insecure-tls"]
  })]
}
