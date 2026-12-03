terraform {
  required_version = ">= 1.17.2"

  required_providers {
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 3.6.0"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 3.3.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9.1"
    }
  }
}

# Aplicado depois de infra/cluster: os provedores precisam do cluster já acessível.
provider "kubernetes" {
  config_path    = var.caminho_kubeconfig
  config_context = var.contexto_kubeconfig
}

provider "helm" {
  kubernetes = {
    config_path    = var.caminho_kubeconfig
    config_context = var.contexto_kubeconfig
  }
}
