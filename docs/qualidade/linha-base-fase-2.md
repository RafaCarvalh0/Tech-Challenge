# Linha de base de testes da fase 2

Este documento registra o resultado da suíte da fase 1 antes de qualquer mudança de código da fase 2. A refatoração (etapa E2) não pode reduzir esses números: nenhum teste removido ou enfraquecido e cobertura igual ou maior.

## Ambiente

| Item | Valor |
|---|---|
| Data | 03/12/2026 |
| Commit de código | `23911b0` (última entrega da fase 1; os commits seguintes até a medição alteram apenas documentação e `.gitignore`) |
| Node | 24.22.3 |
| npm | 11.21.2 |
| Sistema | Windows 11 |

## Resultado

| Verificação | Comando | Resultado |
|---|---|---|
| Lint | `npm run lint` | Sem erros |
| Build | `npm run build` | Sem erros |
| Unitários | `npm run test:cov -- --runInBand` | 33 suítes, 130 testes, todos passando, em 17,5 s |
| Ponta a ponta | `npm run test:ponta-a-ponta -- --runInBand` | **Pendente:** exige o Docker em execução para o banco de teste |

## Cobertura dos unitários

| Métrica | Cobertura |
|---|---|
| Instruções | 100% (587/587) |
| Ramos | 100% (174/174) |
| Funções | 100% (143/143) |
| Linhas | 100% (586/586) |

O mínimo exigido pela configuração do Jest é 80% em cada métrica. A linha de base da fase 2 é 100%: uma queda precisa ser justificada no PR.

## Como reproduzir

```bash
docker compose --profile test up -d banco-dados-teste
# exportar as variáveis de .env.test.example
npm ci
npm run prisma:generate
npm run prisma:deploy
npm run lint
npm run build
npm run test:cov -- --runInBand
npm run test:ponta-a-ponta -- --runInBand
```
