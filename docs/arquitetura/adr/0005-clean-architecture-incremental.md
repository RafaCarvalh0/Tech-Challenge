# ADR 0005 — Evoluir para Clean Architecture de forma incremental

- Status: Proposta
- Data: 03/12/2026
- Responsável: Rafael Abreu de Carvalho — RM378596

## Contexto

A fase 2 exige Clean Code e Clean Architecture. O monólito modular da [ADR 0001](0001-monolito-modular-em-camadas.md) já separa `dominio`, `aplicacao`, `infraestrutura` e `apresentacao` em cada módulo, mas ainda há três desvios:

- `autenticar-administrador.caso-uso.ts` importa NestJS;
- parte da coordenação da abertura e do orçamento está nos repositórios Prisma (`prisma-abertura-ordem-servico.repositorio.ts` e `prisma-orcamento.repositorio.ts`);
- nada impede automaticamente que uma camada interna passe a depender de um framework.

A suíte de testes da fase 1, com rollback, estoque e concorrência, já protege esses fluxos e pode servir de rede de segurança.

## Decisão

Os módulos atuais são mantidos e evoluem por etapas, cada uma validada pela suíte existente:

| Círculo | Pasta |
|---|---|
| Entidades | `dominio` |
| Casos de uso e portas | `aplicacao` |
| Adaptadores de interface | `apresentacao`, `infraestrutura` |
| Frameworks | NestJS, Prisma, nodemailer |

- `dominio` e `aplicacao` não importam NestJS, Prisma, `apresentacao` nem `infraestrutura`. Um teste automático faz a CI falhar se isso acontecer.
- Os casos de uso coordenam o fluxo e os repositórios apenas persistem.
- A porta `UnidadeTrabalho` fornece repositórios ligados à mesma transação, sem expor o Prisma à aplicação.
- Falhas de autenticação usam um erro da aplicação, traduzido para HTTP 401 pelo filtro da apresentação.
- Todas as garantias da [ADR 0004](0004-transacoes-e-controle-de-concorrencia.md) continuam valendo:
  - bloqueio da OS;
  - baixa condicional de estoque;
  - isolamento serializável na abertura;
  - até três tentativas em caso de conflito.

## Alternativas

- **Reescrita completa em novas pastas:** rejeitada. O risco de perder as garantias transacionais é alto, o custo é grande e não há ganho para o avaliador.
- **Manter a estrutura como está:** rejeitada. Os desvios atuais contrariam o requisito da fase 2 e poderiam crescer sem uma verificação automática.

## Consequências positivas

- As regras de negócio podem ser testadas sem banco nem framework.
- Trocar o adaptador de e-mail ou de persistência não altera os casos de uso.
- A CI impede que a dependência entre camadas se degrade.

## Consequências negativas e riscos

- A porta `UnidadeTrabalho` acrescenta uma camada de indireção às transações.
- Uma refatoração pode quebrar transações. A mitigação é executar a suíte E2E sem alterá-la e comparar com a linha de base em `docs/qualidade/linha-base-fase-2.md`.

## Referências

[ADR 0001](0001-monolito-modular-em-camadas.md), [ADR 0004](0004-transacoes-e-controle-de-concorrencia.md), `src/modulos/`.
