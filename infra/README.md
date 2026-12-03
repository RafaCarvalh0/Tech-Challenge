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

## O que o Terraform cria

O Terraform fica em duas pastas, aplicadas nesta ordem. Os provedores `kubernetes` e `helm` só funcionam depois que o cluster existe, por isso a separação.

| Pasta | Recursos |
|---|---|
| `cluster/` | Cluster kind `oficina`, com um nó. O NodePort 30080 da API fica disponível em `127.0.0.1:8080`, sem exposição na rede local. |
| `recursos/` | Namespace `oficina`, PostgreSQL 17.12 em StatefulSet com volume de 1 Gi, Service `oficina-banco:5432`, Secret `oficina-banco-credenciais` e metrics-server (chart 3.14.0). |

A aplicação, o Job de migração e o Mailpit não são criados pelo Terraform. Eles ficam em `k8s/`, para que cada recurso tenha um único dono.

O Secret `oficina-banco-credenciais` tem as chaves `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` e `URL_BANCO_DADOS`. A senha é gerada pelo Terraform e nunca é gravada em arquivo versionado. A URL termina em `connection_limit=5`: seis réplicas usam até 30 das 100 conexões padrão do PostgreSQL.

## Como aplicar

Os comandos rodam na raiz do repositório, com o Docker Desktop em execução.

```powershell
terraform -chdir=infra/cluster init
terraform -chdir=infra/cluster apply

terraform -chdir=infra/recursos init
terraform -chdir=infra/recursos apply
```

Numa máquina de referência, com a imagem do nó já baixada, o processo leva cerca de 75 segundos. Ao final, `kubectl config current-context` mostra `kind-oficina`.

Para conferir o resultado:

```powershell
kubectl get nodes
kubectl -n oficina get pods,pvc,svc
kubectl top nodes
```

O banco aparece como `oficina-banco-0` com estado `Running`. O `kubectl top` pode levar até um minuto para responder depois da criação.

Um novo `terraform plan` deve informar `No changes`.

### Remover tudo

A ordem é a inversa da criação:

```powershell
terraform -chdir=infra/recursos destroy
terraform -chdir=infra/cluster destroy
```

O volume do banco é apagado junto com o cluster.

### Arquivos locais que não vão para o Git

| Arquivo | Conteúdo |
|---|---|
| `*/terraform.tfstate` | Estado, incluindo a senha do banco |
| `*/.terraform/` | Provedores baixados |
| `cluster/oficina-config` | kubeconfig com certificados, gravado pelo provedor kind. Continua existindo depois do `destroy`, mas com certificados inválidos, e é sobrescrito no próximo `apply`. |

Os arquivos `.terraform.lock.hcl` são versionados. Eles fixam os provedores e têm os hashes para Linux (CI), Windows e macOS.

## Implantar a aplicação

Depois do Terraform, a aplicação é implantada com os manifestos de `k8s/`, que usam kustomize:

| Caminho | Conteúdo |
|---|---|
| `k8s/base/` | ConfigMap `oficina-config`, Job `oficina-migracao`, Deployment e Service `oficina-api` (NodePort 30080) e Mailpit `oficina-email` |
| `k8s/overlays/local/` | Imagens `oficina-api:local` e `oficina-migracao:local`, construídas na máquina |
| `k8s/overlays/ci/` | Imagens do GHCR, com a tag definida pela pipeline, e `imagePullSecrets` |
| `k8s/segredo-exemplo.yaml` | Só um exemplo do Secret `oficina-segredos`. Não é aplicado e não deve ter valores reais |

Os comandos rodam no Git Bash, na raiz do repositório:

```bash
docker build --target runtime -t oficina-api:local .
docker build --target migracao -t oficina-migracao:local .
kind load docker-image oficina-api:local oficina-migracao:local --name oficina

scripts/criar-segredos.sh .env
scripts/implantar.sh local
```

- `criar-segredos.sh` lê só `SEGREDO_JWT`, `USUARIO_ADMINISTRADOR` e `SENHA_ADMINISTRADOR` do arquivo informado. O arquivo não é executado.
- `implantar.sh`:
  1. aplica e espera o Job de migração;
  2. aplica o restante e espera o rollout da API e do Mailpit.

  Se a migração falhar, a API não é atualizada e a versão anterior continua no ar. Em qualquer falha, o script mostra Pods, eventos e logs, e sai com código diferente de zero. Ele pode ser executado de novo sem efeitos colaterais.

Por padrão, os dois scripts usam o contexto `kind-oficina`. Para usar outro, defina a variável `CONTEXTO_KUBE`.

Para conferir:

```bash
curl localhost:8080/api/saude/prontidao
kubectl -n oficina get pods
```

O primeiro comando deve responder `{"situacao":"pronto"}`. O segundo deve mostrar duas réplicas da API `Running`, o Mailpit `Running`, o banco `Running` e a migração `Completed`.

O Swagger fica em `http://localhost:8080/docs`. A interface do Mailpit é aberta com:

```bash
kubectl -n oficina port-forward svc/oficina-email 8025:8025
```

### Comportamento das probes

| Probe | Rota | Motivo |
|---|---|---|
| `startupProbe` | `/api/saude` | Dá até 60 s para a aplicação subir |
| `livenessProbe` | `/api/saude` | Não consulta o banco: uma queda dele não deve reiniciar a API |
| `readinessProbe` | `/api/saude/prontidao` | Tira o Pod do Service enquanto o banco não responde. O tempo limite de 3 s cobre os 2 s da rota |

No encerramento, o `preStop` espera 5 s para o Service tirar o Pod da rota, e então a aplicação recebe o SIGTERM e fecha as conexões. Num teste com tráfego contínuo, nenhuma requisição falhou durante a troca de um Pod.
