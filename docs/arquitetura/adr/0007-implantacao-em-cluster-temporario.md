# ADR 0007 — Implantar na pipeline em um cluster temporário

- Status: Proposta
- Data: 03/12/2026
- Responsável: Rafael Abreu de Carvalho — RM378596

## Contexto

A fase 2 exige uma pipeline que faça o build, rode os testes, gere a imagem e implante o banco, o cluster e os manifestos. O cluster do grupo é local ([ADR 0006](0006-kind-e-terraform.md)), e por isso um runner hospedado pelo GitHub não consegue alcançá-lo. O repositório é público, e a aula 2 de CI/CD não recomenda runners próprios nesse caso, pois um PR externo poderia executar código na máquina do grupo.

## Decisão

Em cada push para a `main`, a pipeline faz o seguinte:

1. publica as imagens da aplicação e da migração no GHCR, com a tag do commit;
2. cria um cluster kind no próprio runner, com o mesmo Terraform usado localmente;
3. cria os Secrets a partir dos GitHub Secrets;
4. executa a migração e aplica os manifestos;
5. espera o rollout e roda o smoke test;
6. destrói o cluster, mesmo em caso de falha.

Se algo falhar, a pipeline mostra os eventos, o estado dos Pods e os logs antes de destruir o cluster.

## Alternativas

- **Runner próprio na máquina do grupo:** rejeitado pelo risco de segurança em repositório público.
- **Cluster em nuvem permanente:** rejeitado pelo custo e por estar fora do escopo.
- **Apenas validar os arquivos, sem implantar:** rejeitado porque não prova a implantação exigida.

## Consequências positivas

- Toda mudança na `main` prova que Terraform, imagens, migração e manifestos funcionam juntos, a partir do zero.
- Nenhuma credencial do ambiente local sai da máquina do grupo.
- A pipeline e o ambiente local usam os mesmos arquivos, o que evita divergência entre eles.

## Consequências negativas e riscos

- **Limite declarado no README:** a pipeline prova a automação, mas não mantém um ambiente no ar. A demonstração usa o cluster kind local.
- Cada execução leva alguns minutos a mais para criar e destruir o cluster.
- O primeiro pull de um pacote privado do GHCR exige o Secret `ghcr-credenciais`, criado pela pipeline com o `GITHUB_TOKEN`.

## Referências

`.github/workflows/ci.yml`, `scripts/implantar.sh`, `scripts/smoke-test.sh`, [ADR 0006](0006-kind-e-terraform.md).
