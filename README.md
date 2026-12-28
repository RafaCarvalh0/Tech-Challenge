# Tech Challenge - Sistema de Oficina

## Identificação da entrega

- Curso: SOAT — Software Architecture
- Fase: 1
- Grupo: 32
- Integrante: Rafael Abreu de Carvalho — RM378596
- Discord: Rafael Carvalho - rm378596

## Objetivo do projeto

Desenvolver uma API para apoiar o atendimento, orçamento, execução e acompanhamento de serviços de uma oficina mecânica.

## Descrição resumida da solução

MVP de um sistema integrado que permite à oficina cadastrar clientes, veículos, serviços e peças/insumos; abrir e acompanhar ordens de serviço; gerar orçamentos; controlar estoque; e disponibilizar ao cliente um acompanhamento público protegido por código privado.

## Funcionalidades implementadas

- CRUD de clientes, veículos, serviços e peças/insumos.
- Validação e normalização de CPF/CNPJ.
- Validação de placas brasileiras antigas e Mercosul.
- Abertura, listagem, detalhamento e transições de ordens de serviço.
- Composição da OS, orçamento automático, aprovação e controle de estoque.
- Validação de propriedade do veículo antes da criação da OS.
- Autenticação JWT das APIs administrativas.
- Acompanhamento público da OS com código privado.
- Abertura transacional de cliente, veículo, OS e composição.
- Indicador administrativo de tempo médio de execução por serviço.
- Swagger/OpenAPI.
- Testes unitários, cobertura e fluxo E2E com PostgreSQL real.

## Tecnologias

- Node.js 24
- TypeScript
- NestJS 11
- PostgreSQL 17
- Prisma ORM 6
- Jest e Supertest
- Swagger/OpenAPI
- Docker e Docker Compose

## Por que PostgreSQL

Clientes, veículos e ordens de serviço possuem relações claras e precisam de integridade referencial. O PostgreSQL oferece transações ACID, constraints, índices e bom suporte para consultas relacionais, sendo adequado para controle de estoque, orçamento e histórico nas próximas etapas.

## Arquitetura

O projeto é um monólito modular organizado em quatro camadas:

- `dominio`: entidades, objetos de valor e regras de negócio.
- `aplicacao`: casos de uso e contratos de repositório.
- `infraestrutura`: persistência PostgreSQL com Prisma.
- `apresentacao`: controllers REST, DTOs e documentação Swagger.

Os módulos são `autenticacao`, `clientes`, `veiculos`, `servicos`, `pecas-insumos`, `ordens-servico`, `acompanhamento` e `indicadores`. O domínio não depende de NestJS ou Prisma.

```text
src/
  banco-dados/
  saude/
  modulos/
    clientes/
    veiculos/
    servicos/
    pecas-insumos/
    ordens-servico/
    autenticacao/
    acompanhamento/
    indicadores/
  compartilhado/
prisma/
  migrations/
  schema.prisma
testes/
```
Documentos complementares:

- [Modelo C4](docs/arquitetura/c4.md)
- [Visão arquitetural](docs/arquitetura/visao-arquitetural.md)
- [Requisitos e rastreabilidade](docs/arquitetura/requisitos.md)
- [ADRs e DAS](docs/arquitetura/das.md)

## Pré-requisitos

- Node.js 24 ou superior
- npm
- Docker Desktop com Docker Compose

## Execução com Docker

Antes da primeira execução, copie `.env.example` para `.env` e substitua `SEGREDO_JWT`, `USUARIO_ADMINISTRADOR` e `SENHA_ADMINISTRADOR` por valores próprios.

```bash
docker compose up --build
```

O compose sobe os seguintes serviços:

| Serviço | Função |
|---|---|
| `banco-dados` | PostgreSQL 17, com volume persistente |
| `migracao` | Aplica as migrations do Prisma e encerra |
| `aplicacao` | API, iniciada só depois da migração concluir |
| `oficina-email` | Mailpit, que captura os e-mails enviados (SMTP na porta 1025, interface em `http://localhost:8025`) |

A API ficará disponível em `http://localhost:3000/api/saude` e o Swagger em `http://localhost:3000/docs`. A rota `http://localhost:3000/api/saude/prontidao` também confere o acesso ao banco e responde 503 quando ele está indisponível.

Para conferir a situação dos serviços, use `docker compose ps`: a aplicação, o banco e o Mailpit aparecem como `healthy`, e a migração como `exited (0)`.

Para encerrar o ambiente sem apagar os dados:

```bash
docker compose down
```

## Execução local

Antes da primeira execução, copie `.env.example` para `.env`.

Para iniciar todo o ambiente local com um único comando:

```bash
npm run iniciar
```

O comando inicia o banco PostgreSQL no Docker, instala as dependências,
gera o Prisma, aplica as migrations e mantém a API em execução.

Ou execute as etapas manualmente:

1. Inicie apenas o PostgreSQL:

```bash
docker compose up -d banco-dados
```

2. Instale as dependências e prepare o banco:

```bash
npm ci
npm run prisma:generate
npm run prisma:deploy
```

3. Inicie a API:

```bash
npm run start:dev
```

## Endpoints principais

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/api/saude` | Verifica a saúde da API |
| POST | `/api/autenticacao/login` | Obtém o token administrativo |
| POST | `/api/clientes` | Cadastra um cliente |
| GET | `/api/clientes` | Lista clientes |
| GET | `/api/clientes/:identificador` | Detalha um cliente |
| PATCH | `/api/clientes/:identificador` | Atualiza um cliente |
| DELETE | `/api/clientes/:identificador` | Exclui um cliente |
| POST | `/api/veiculos` | Cadastra um veículo |
| GET | `/api/veiculos` | Lista veículos |
| GET | `/api/veiculos/:identificador` | Detalha um veículo |
| PATCH | `/api/veiculos/:identificador` | Atualiza um veículo |
| DELETE | `/api/veiculos/:identificador` | Exclui um veículo |
| POST | `/api/servicos` | Cadastra um serviço |
| GET | `/api/servicos` | Lista serviços |
| GET | `/api/servicos/:identificador` | Detalha um serviço |
| PATCH | `/api/servicos/:identificador` | Atualiza um serviço |
| DELETE | `/api/servicos/:identificador` | Exclui um serviço |
| POST | `/api/pecas-insumos` | Cadastra uma peça ou insumo |
| GET | `/api/pecas-insumos` | Lista peças e insumos |
| GET | `/api/pecas-insumos/:identificador` | Detalha uma peça ou insumo |
| PATCH | `/api/pecas-insumos/:identificador` | Atualiza uma peça ou insumo |
| PATCH | `/api/pecas-insumos/:identificador/estoque` | Registra entrada ou saída de estoque |
| DELETE | `/api/pecas-insumos/:identificador` | Exclui uma peça ou insumo |
| POST | `/api/ordens-servico` | Cria uma ordem de serviço |
| POST | `/api/ordens-servico/abertura` | Abre uma OS com cliente, veículo, serviços e peças em uma só chamada |
| GET | `/api/ordens-servico` | Lista ordens, com filtros opcionais |
| GET | `/api/ordens-servico/:identificador` | Consulta uma ordem de serviço |
| GET | `/api/ordens-servico/:identificador/status` | Consulta só o status da OS e a data da última atualização |
| PUT | `/api/ordens-servico/:identificador/composicao` | Define serviços, peças e insumos da OS |
| POST | `/api/ordens-servico/:identificador/orcamento` | Gera e disponibiliza o orçamento |
| PATCH | `/api/ordens-servico/:identificador/orcamento/decisao` | Registra aprovação ou rejeição do orçamento |
| PATCH | `/api/ordens-servico/:identificador/acoes/:acao` | Executa uma transição de status da OS |
| GET | `/api/acompanhamento/ordens-servico/:identificador` | Consulta pública com `X-Codigo-Acompanhamento` |
| PATCH | `/api/acompanhamento/ordens-servico/:identificador/orcamento/decisao` | Registra a decisão pública do cliente com `X-Codigo-Acompanhamento` |
| GET | `/api/indicadores/tempo-medio-servicos` | Calcula o tempo médio de execução por serviço |

As rotas administrativas exigem `Authorization: Bearer <token>`. As ações aceitas para a OS são `INICIAR_DIAGNOSTICO`, `SOLICITAR_APROVACAO`, `APROVAR`, `REJEITAR`, `FINALIZAR` e `ENTREGAR`. O contrato completo, incluindo corpos e respostas, está disponível no Swagger.

## Collection das APIs

A collection do Postman está em [docs/api/oficina.postman_collection.json](docs/api/oficina.postman_collection.json), com todas as rotas na ordem do atendimento.

1. Importe o arquivo no Postman.
2. Nas variáveis da collection, preencha `usuario` e `senha` com os valores do seu `.env`.
3. Execute a collection inteira. O login guarda o token, e cada cadastro guarda o identificador usado pelas requisições seguintes.

Com a API no Kubernetes, troque a variável `baseUrl` para `http://localhost:8080/api`.

## Autenticação administrativa

Defina `USUARIO_ADMINISTRADOR`, `SENHA_ADMINISTRADOR` e `SEGREDO_JWT` no arquivo `.env`. Os valores do `.env.example` são somente exemplos e a senha deve ser substituída antes da execução.

Envie as credenciais configuradas para `POST /api/autenticacao/login`:

```json
{
  "usuario": "administrador",
  "senha": "senha-configurada-no-env"
}
```

Use o token retornado no cabeçalho `Authorization: Bearer <token>` das rotas administrativas. Apenas `/api/saude`, `/api/autenticacao/login` e as rotas de acompanhamento com código privado são públicas.

## Testes

Testes unitários:

```bash
npm test -- --runInBand
```

Cobertura dos domínios críticos:

```bash
npm run test:cov -- --runInBand
```

Resultado atual da suíte unitária e da cobertura:

- 33 suítes passando.
- 130 testes passando.
- Statements: 100%.
- Branches: 100%.
- Functions: 100%.
- Lines: 100%.

As validações complementares de qualidade também foram executadas com sucesso:

```bash
npm run lint
npm run build
```

Testes E2E usam obrigatoriamente um banco temporário cujo nome termina em `_teste`. A proteção impede que a limpeza do teste seja executada no banco normal de desenvolvimento.

Inicie o banco exclusivo, com o arquivo `.env` já criado a partir do `.env.example`:

```bash
docker compose --profile test up -d banco-dados-teste
```

No PowerShell:

```powershell
$env:URL_BANCO_DADOS="postgresql://postgres:postgres@localhost:5433/oficina_teste?schema=public"
npm run prisma:deploy
npm run test:ponta-a-ponta -- --runInBand
```

No Bash:

```bash
export URL_BANCO_DADOS="postgresql://postgres:postgres@localhost:5433/oficina_teste?schema=public"
npm run prisma:deploy
npm run test:ponta-a-ponta -- --runInBand
```

O serviço `banco-dados-teste` usa armazenamento temporário e pode ser encerrado com `docker compose --profile test stop banco-dados-teste`.

O limite configurado é de 80% para statements, branches, functions e lines nas camadas `dominio` e `aplicacao`. A configuração também inclui o domínio compartilhado.

## Segurança

A API valida os dados recebidos e bloqueia campos não declarados nos DTOs. Consulte o [relatório de dependências](docs/security/npm-audit-2026-10-31.md) e o [checklist OWASP Top 10](docs/security/owasp-top-10.md).

Na verificação de 31/10/2026, o `npm audit` registrou 36 vulnerabilidades (4 baixas, 29 moderadas e 3 altas). A auditoria sem dependências de desenvolvimento registrou 3 vulnerabilidades altas na cadeia Prisma/deepmerge-ts. As correções automáticas com `--force` não foram aplicadas porque exigem mudanças principais ou versões incompatíveis das ferramentas.

A autenticação JWT protege todas as APIs administrativas. As credenciais e o segredo são obrigatoriamente configurados por variáveis de ambiente; a rota de saúde e o acompanhamento com código privado permanecem públicos.

## Materiais da entrega acadêmica

- Repositório público: [github.com/RafaCarvalh0/Tech-Challenge](https://github.com/RafaCarvalh0/Tech-Challenge)
- Documentação DDD no repositório: [docs/ddd/README.md](docs/ddd/README.md)
- Quadro DDD no Miro: [documentação visual](https://miro.com/app/board/uXjVEXBA6FI=/?share_link_id=625881083702)
- Collection das APIs: [docs/api/oficina.postman_collection.json](docs/api/oficina.postman_collection.json)
- Estratégia e evidências de testes: [docs/qualidade/](docs/qualidade/)
- Matriz de aderência: [docs/entrega/matriz-aderencia-fase-1.md](docs/entrega/matriz-aderencia-fase-1.md)
- PDF final: entregue separadamente, fora do repositório.
- Vídeo da entrega: [youtube.com/watch?v=O61U_2Skc6M](https://www.youtube.com/watch?v=O61U_2Skc6M)

## Versão da entrega

- Branch: `main`
- Hash final: informado no PDF da entrega
- Última validação técnica: `6eb499edef5dba4210998a169a97969e2b615a0e` (lint, build, testes unitários e E2E). Os commits posteriores não alteram o código da aplicação.
