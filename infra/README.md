# Infraestrutura

Este diretório guarda o Terraform que cria o cluster Kubernetes local e os recursos de base. As decisões estão nas ADRs [0006](../docs/arquitetura/adr/0006-kind-e-terraform.md) e [0007](../docs/arquitetura/adr/0007-implantacao-em-cluster-temporario.md).

## Ferramentas

Versões testadas pelo grupo em 03/12/2026. Versões mais novas costumam funcionar. A do Terraform é exigida em `required_version`.

| Ferramenta | Versão testada | Conferência | Instalação no Windows |
|---|---|---|---|
| Docker Desktop | motor 28.3.3 | `docker version` | [docker.com](https://www.docker.com/products/docker-desktop/) |
| kubectl | 1.37.3 | `kubectl version --client` | `winget install --id Kubernetes.kubectl --version 1.37.3 --exact` |
| kind | 0.33.0 | `kind version` | `winget install --id Kubernetes.kind --version 0.33.0 --exact` |
| Terraform | 1.17.2 | `terraform version` | `winget install --id Hashicorp.Terraform --version 1.17.2 --exact` |
| k6 | 2.4.0 | `k6 version` | `winget install --id GrafanaLabs.k6 --version 2.4.0 --exact` |
| Node.js | 24.22.3 | `node -v` | [nodejs.org](https://nodejs.org/) |

O cluster usa Kubernetes 1.37.0, com a imagem de nó fixada por digest:

```text
kindest/node:v1.37.0@sha256:a1ed56cfb0e7b93589bdf97c8cd566405a265939e3620fc4f5de89adff580ae5
```

### kubectl do Docker Desktop

O Docker Desktop instala o próprio kubectl em `C:\Program Files\Docker\Docker\resources\bin`, que fica no PATH do sistema. Esse kubectl pode estar várias versões atrás do cluster. Na máquina de referência, era o 1.32.2. O kubectl só tem suporte garantido até uma versão menor de diferença do servidor.

Para usar o kubectl instalado pelo winget, coloque a pasta dele **no início do PATH do sistema**. O Windows monta o PATH com o do sistema antes do PATH do usuário, então colocá-la no PATH do usuário não adianta. Depois, abra um terminal novo e confira:

```powershell
(Get-Command kubectl).Source
kubectl version --client
```

O primeiro comando deve apontar para a pasta do winget, e o segundo deve mostrar a versão 1.37.3.

### Teste rápido do ambiente

Cada máquina deve conseguir criar e apagar um cluster descartável:

```powershell
kind create cluster --name teste-e0 --wait 120s
kubectl get nodes --context kind-teste-e0
kind delete cluster --name teste-e0
```

Na primeira execução, o kind baixa a imagem do nó, de cerca de 1,3 GB. Se a criação falhar nesse momento, repita o comando.
