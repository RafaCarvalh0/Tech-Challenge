# ADR 0006 — Executar em cluster kind local provisionado com Terraform

- Status: Proposta
- Data: 03/12/2026
- Responsável: Rafael Abreu de Carvalho — RM378596

## Contexto

A fase 2 exige três coisas:

- implantação em Kubernetes, com Deployment, Service, ConfigMap, Secret e HPA;
- provisionamento do cluster e do banco com Terraform;
- reprodução completa por quem avalia.

O grupo decidiu usar um cluster local, sem custo de nuvem. O provedor Terraform de Kubernetes só consegue planejar quando o cluster já existe e está acessível.

## Decisão

O cluster é criado com o kind. O Terraform fica em duas pastas, aplicadas nesta ordem:

| Pasta ou ferramenta | Cria |
|---|---|
| `infra/cluster` (provedor `tehcyx/kind`) | Cluster `oficina` e mapeamento da porta 30080 do nó para `localhost:8080` |
| `infra/recursos` (provedores `kubernetes`, `helm` e `random`) | Namespace `oficina`, PostgreSQL 17 em StatefulSet com volume, Service `oficina-banco`, Secret `oficina-banco-credenciais` e metrics-server |
| `k8s/` (kustomize) | ConfigMap, Job de migração, Deployment, Service, HPA e Mailpit |
| `scripts/criar-segredos.sh` | Secret `oficina-segredos` da aplicação |

- Cada recurso tem um único dono.
- O estado do Terraform fica local e fora do Git, porque contém credenciais.
- O arquivo `.terraform.lock.hcl` é versionado.
- A senha do banco é gerada pelo Terraform e nunca é escrita em arquivo versionado.

## Alternativas

- **minikube ou k3d:** equivalentes para o requisito. O kind foi escolhido porque também roda no runner do GitHub ([ADR 0007](0007-implantacao-em-cluster-temporario.md)), e assim o mesmo código serve aos dois ambientes.
- **Nuvem gerenciada (EKS, AKS ou GKE):** rejeitada por custo e por não ser exigida.
- **Uma única pasta Terraform:** rejeitada. Os provedores Kubernetes e Helm falham no planejamento enquanto o cluster ainda não existe.
- **Banco e aplicação no Helm:** rejeitado para a aplicação. YAML com kustomize é mais legível para a avaliação. O Helm só é usado para o metrics-server.

## Consequências positivas

- Qualquer pessoa reproduz o ambiente a partir de um clone, sem conta em nuvem.
- O mesmo Terraform e os mesmos manifestos servem ao ambiente local e à pipeline.
- `terraform destroy` remove tudo sem deixar resíduos.

## Consequências negativas e riscos

- O ambiente depende da memória da máquina local. Kind, banco e teste de carga precisam caber juntos.
- O estado local não é compartilhado entre os membros do grupo. Cada máquina tem o seu cluster.
- O kind exige `--kubelet-insecure-tls` no metrics-server. Isso é aceitável em um cluster local e descartável.

## Referências

`infra/cluster`, `infra/recursos`, `k8s/`, [ADR 0007](0007-implantacao-em-cluster-temporario.md).
