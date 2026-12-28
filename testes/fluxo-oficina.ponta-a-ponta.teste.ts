import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import requisicao = require('supertest');

import { ModuloAplicacao } from '../src/aplicacao.module';
import { ServicoPrisma } from '../src/banco-dados/prisma.servico';
import { FiltroExcecaoAplicacao } from '../src/compartilhado/apresentacao/excecao-aplicacao.filtro';
import { validarUrlBancoDadosTeste } from './seguranca-banco-dados';

describe('Fluxo da oficina (ponta a ponta)', () => {
  let aplicacao: INestApplication;
  let servicoPrisma: ServicoPrisma;
  let tokenAdministrador: string;

  function requisicaoAdministrativa() {
    const servidor = aplicacao.getHttpServer();
    const autenticar = (teste: requisicao.Test): requisicao.Test =>
      teste.auth(tokenAdministrador, { type: 'bearer' });
    return {
      get: (caminho: string) => autenticar(requisicao(servidor).get(caminho)),
      post: (caminho: string) => autenticar(requisicao(servidor).post(caminho)),
      put: (caminho: string) => autenticar(requisicao(servidor).put(caminho)),
      patch: (caminho: string) =>
        autenticar(requisicao(servidor).patch(caminho)),
      delete: (caminho: string) =>
        autenticar(requisicao(servidor).delete(caminho)),
    };
  }

  async function prepararOrcamentoParaDecisao(dados: {
    sufixo: string;
    cpfCnpj: string;
    placa: string;
    quantidadeEstoque: number;
    quantidadeOrcamento: number;
  }): Promise<{
    ordemServicoId: string;
    pecaInsumoId: string;
    codigoAcompanhamento: string;
  }> {
    const respostaCliente = await requisicaoAdministrativa()
      .post('/api/clientes')
      .send({ nome: `Cliente ${dados.sufixo}`, cpfCnpj: dados.cpfCnpj })
      .expect(201);
    const respostaVeiculo = await requisicaoAdministrativa()
      .post('/api/veiculos')
      .send({
        clienteId: respostaCliente.body.identificador,
        placa: dados.placa,
        marca: 'Renault',
        modelo: 'Kwid',
        ano: 2024,
      })
      .expect(201);
    const respostaOrdem = await requisicaoAdministrativa()
      .post('/api/ordens-servico')
      .send({
        clienteId: respostaCliente.body.identificador,
        veiculoId: respostaVeiculo.body.identificador,
        descricao: `Orçamento para ${dados.sufixo}`,
      })
      .expect(201);
    const respostaPeca = await requisicaoAdministrativa()
      .post('/api/pecas-insumos')
      .send({
        codigo: `PECA-${dados.sufixo}`,
        nome: `Peça ${dados.sufixo}`,
        precoUnitarioEmCentavos: 7000,
        quantidadeEstoque: dados.quantidadeEstoque,
      })
      .expect(201);

    await requisicaoAdministrativa()
      .patch(
        `/api/ordens-servico/${respostaOrdem.body.identificador}/acoes/INICIAR_DIAGNOSTICO`,
      )
      .expect(200);
    await requisicaoAdministrativa()
      .put(`/api/ordens-servico/${respostaOrdem.body.identificador}/composicao`)
      .send({
        servicos: [],
        pecasInsumos: [
          {
            pecaInsumoId: respostaPeca.body.identificador,
            quantidade: dados.quantidadeOrcamento,
          },
        ],
      })
      .expect(200);
    await requisicaoAdministrativa()
      .post(`/api/ordens-servico/${respostaOrdem.body.identificador}/orcamento`)
      .expect(201);

    const ordemPersistida = await servicoPrisma.ordemServico.findUniqueOrThrow({
      where: { identificador: respostaOrdem.body.identificador },
      select: { codigoAcompanhamento: true },
    });

    return {
      ordemServicoId: respostaOrdem.body.identificador,
      pecaInsumoId: respostaPeca.body.identificador,
      codigoAcompanhamento: ordemPersistida.codigoAcompanhamento,
    };
  }

  async function cadastrarItensAbertura(sufixo: string): Promise<{
    servicoId: string;
    pecaInsumoId: string;
  }> {
    const respostaServico = await requisicaoAdministrativa()
      .post('/api/servicos')
      .send({ nome: `Serviço ${sufixo}`, precoEmCentavos: 10000 })
      .expect(201);
    const respostaPeca = await requisicaoAdministrativa()
      .post('/api/pecas-insumos')
      .send({
        codigo: `PECA-${sufixo}`,
        nome: `Peça ${sufixo}`,
        precoUnitarioEmCentavos: 2500,
        quantidadeEstoque: 10,
      })
      .expect(201);
    return {
      servicoId: respostaServico.body.identificador,
      pecaInsumoId: respostaPeca.body.identificador,
    };
  }

  async function consultarEstoque(pecaInsumoId: string): Promise<unknown> {
    const resposta = await requisicaoAdministrativa()
      .get(`/api/pecas-insumos/${pecaInsumoId}`)
      .expect(200);
    return resposta.body.quantidadeEstoque;
  }

  beforeAll(async () => {
    validarUrlBancoDadosTeste(process.env.URL_BANCO_DADOS);

    const referenciaModulo = await Test.createTestingModule({
      imports: [ModuloAplicacao],
    }).compile();

    aplicacao = referenciaModulo.createNestApplication();
    aplicacao.setGlobalPrefix('api');
    aplicacao.useGlobalFilters(new FiltroExcecaoAplicacao());
    aplicacao.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await aplicacao.init();

    const respostaLogin = await requisicao(aplicacao.getHttpServer())
      .post('/api/autenticacao/login')
      .send({ usuario: 'administrador', senha: 'senha-de-teste' })
      .expect(201);
    tokenAdministrador = respostaLogin.body.accessToken;

    servicoPrisma = aplicacao.get(ServicoPrisma);
    await servicoPrisma.orcamento.deleteMany();
    await servicoPrisma.itemPecaInsumoOrdem.deleteMany();
    await servicoPrisma.itemServicoOrdem.deleteMany();
    await servicoPrisma.pecaInsumo.deleteMany();
    await servicoPrisma.servico.deleteMany();
    await servicoPrisma.ordemServico.deleteMany();
    await servicoPrisma.veiculo.deleteMany();
    await servicoPrisma.cliente.deleteMany();
  });

  afterAll(async () => {
    await servicoPrisma.orcamento.deleteMany();
    await servicoPrisma.itemPecaInsumoOrdem.deleteMany();
    await servicoPrisma.itemServicoOrdem.deleteMany();
    await servicoPrisma.pecaInsumo.deleteMany();
    await servicoPrisma.servico.deleteMany();
    await servicoPrisma.ordemServico.deleteMany();
    await servicoPrisma.veiculo.deleteMany();
    await servicoPrisma.cliente.deleteMany();
    await aplicacao.close();
  });

  it('cria e consulta cliente, veículo e ordem de serviço recebida', async () => {
    const respostaCliente = await requisicaoAdministrativa()
      .post('/api/clientes')
      .send({ nome: 'Maria da Silva', cpfCnpj: '529.982.247-25' })
      .expect(201);

    const respostaVeiculo = await requisicaoAdministrativa()
      .post('/api/veiculos')
      .send({
        clienteId: respostaCliente.body.identificador,
        placa: 'ABC1D23',
        marca: 'Honda',
        modelo: 'Civic',
        ano: 2022,
      })
      .expect(201);

    const respostaOrdemServico = await requisicaoAdministrativa()
      .post('/api/ordens-servico')
      .send({
        clienteId: respostaCliente.body.identificador,
        veiculoId: respostaVeiculo.body.identificador,
        descricao: 'Troca de óleo e diagnóstico dos freios',
      })
      .expect(201);

    expect(respostaOrdemServico.body).toMatchObject({
      clienteId: respostaCliente.body.identificador,
      veiculoId: respostaVeiculo.body.identificador,
      status: 'RECEBIDA',
      codigoAcompanhamento: expect.any(String),
    });

    await requisicaoAdministrativa()
      .get(`/api/ordens-servico/${respostaOrdemServico.body.identificador}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.status).toBe('RECEBIDA');
      });
  });

  it('lista, edita e exclui cliente sem vínculos', async () => {
    const respostaCriacao = await requisicaoAdministrativa()
      .post('/api/clientes')
      .send({ nome: 'Carlos Souza', cpfCnpj: '111.444.777-35' })
      .expect(201);

    await requisicaoAdministrativa()
      .get('/api/clientes')
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              identificador: respostaCriacao.body.identificador,
              nome: 'Carlos Souza',
            }),
          ]),
        );
      });

    await requisicaoAdministrativa()
      .patch(`/api/clientes/${respostaCriacao.body.identificador}`)
      .send({ nome: 'Carlos de Souza' })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.nome).toBe('Carlos de Souza');
      });

    await requisicaoAdministrativa()
      .delete(`/api/clientes/${respostaCriacao.body.identificador}`)
      .expect(204);

    await requisicaoAdministrativa()
      .get(`/api/clientes/${respostaCriacao.body.identificador}`)
      .expect(404);
  });

  it('cadastra, consulta, altera e remove o e-mail do cliente', async () => {
    const respostaCriacao = await requisicaoAdministrativa()
      .post('/api/clientes')
      .send({
        nome: 'Eva Email',
        cpfCnpj: '14725836982',
        email: 'Eva@Example.com',
      })
      .expect(201);
    const caminhoCliente = `/api/clientes/${respostaCriacao.body.identificador}`;
    const consultarEmail = async (): Promise<unknown> => {
      const resposta = await requisicaoAdministrativa()
        .get(caminhoCliente)
        .expect(200);
      return resposta.body.email;
    };

    expect(await consultarEmail()).toBe('eva@example.com');

    await requisicaoAdministrativa()
      .patch(caminhoCliente)
      .send({ email: 'eva.nova@example.com' })
      .expect(200);
    expect(await consultarEmail()).toBe('eva.nova@example.com');

    await requisicaoAdministrativa()
      .patch(caminhoCliente)
      .send({ email: null })
      .expect(200);
    expect(await consultarEmail()).toBeNull();
  });

  it('recusa e-mail inválido sem cadastrar o cliente', async () => {
    await requisicaoAdministrativa()
      .post('/api/clientes')
      .send({
        nome: 'Eva Email Inválido',
        cpfCnpj: '36925814755',
        email: 'eva@example',
      })
      .expect(400)
      .expect((resposta) => {
        expect(resposta.body.mensagem).toBe('E-mail inválido');
      });
    await expect(
      servicoPrisma.cliente.count({ where: { nome: 'Eva Email Inválido' } }),
    ).resolves.toBe(0);
  });

  it('lista, edita e exclui veículo sem ordem de serviço', async () => {
    const respostaCliente = await requisicaoAdministrativa()
      .post('/api/clientes')
      .send({ nome: 'Fernanda Lima', cpfCnpj: '123.456.789-09' })
      .expect(201);

    const respostaVeiculo = await requisicaoAdministrativa()
      .post('/api/veiculos')
      .send({
        clienteId: respostaCliente.body.identificador,
        placa: 'BRA2E19',
        marca: 'Toyota',
        modelo: 'Corolla',
        ano: 2023,
      })
      .expect(201);

    await requisicaoAdministrativa()
      .get(`/api/veiculos?clienteId=${respostaCliente.body.identificador}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toEqual([
          expect.objectContaining({
            identificador: respostaVeiculo.body.identificador,
            placa: 'BRA2E19',
          }),
        ]);
      });

    await requisicaoAdministrativa()
      .patch(`/api/veiculos/${respostaVeiculo.body.identificador}`)
      .send({ modelo: 'Corolla Altis', ano: 2024 })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          modelo: 'Corolla Altis',
          ano: 2024,
        });
      });

    await requisicaoAdministrativa()
      .delete(`/api/veiculos/${respostaVeiculo.body.identificador}`)
      .expect(204);
  });

  it('lista, detalha e controla as transições da ordem de serviço', async () => {
    const respostaCliente = await requisicaoAdministrativa()
      .post('/api/clientes')
      .send({ nome: 'Roberto Alves', cpfCnpj: '935.411.347-80' })
      .expect(201);

    const respostaVeiculo = await requisicaoAdministrativa()
      .post('/api/veiculos')
      .send({
        clienteId: respostaCliente.body.identificador,
        placa: 'DEF4G56',
        marca: 'Ford',
        modelo: 'Ka',
        ano: 2020,
      })
      .expect(201);

    const respostaOrdem = await requisicaoAdministrativa()
      .post('/api/ordens-servico')
      .send({
        clienteId: respostaCliente.body.identificador,
        veiculoId: respostaVeiculo.body.identificador,
        descricao: 'Diagnóstico completo',
      })
      .expect(201);

    await requisicaoAdministrativa()
      .get(
        `/api/ordens-servico?clienteId=${respostaCliente.body.identificador}&status=RECEBIDA`,
      )
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toEqual([
          expect.objectContaining({
            identificador: respostaOrdem.body.identificador,
            status: 'RECEBIDA',
          }),
        ]);
      });

    await requisicaoAdministrativa()
      .get(`/api/ordens-servico/${respostaOrdem.body.identificador}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          cliente: {
            identificador: respostaCliente.body.identificador,
            cpfCnpj: '93541134780',
          },
          veiculo: {
            identificador: respostaVeiculo.body.identificador,
            placa: 'DEF4G56',
          },
        });
      });

    await requisicaoAdministrativa()
      .patch(
        `/api/ordens-servico/${respostaOrdem.body.identificador}/acoes/INICIAR_DIAGNOSTICO`,
      )
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.status).toBe('EM_DIAGNOSTICO');
      });

    await requisicaoAdministrativa()
      .patch(
        `/api/ordens-servico/${respostaOrdem.body.identificador}/acoes/SOLICITAR_APROVACAO`,
      )
      .expect(400);
  });

  it('abre OS completa cadastrando ou reutilizando cliente e veículo', async () => {
    const { servicoId, pecaInsumoId } =
      await cadastrarItensAbertura('Abertura');

    const primeiraOrdem = await requisicaoAdministrativa()
      .post('/api/ordens-servico/abertura')
      .send({
        cliente: {
          nome: 'Juliana Costa',
          cpfCnpj: '390.533.447-05',
          email: 'juliana@example.com',
        },
        veiculo: {
          placa: 'GHI5J67',
          marca: 'Chevrolet',
          modelo: 'Onix',
          ano: 2021,
        },
        descricao: 'Revisão preventiva',
        servicos: [{ servicoId, quantidade: 1 }],
        pecasInsumos: [{ pecaInsumoId, quantidade: 2 }],
      })
      .expect(201);

    const segundaOrdem = await requisicaoAdministrativa()
      .post('/api/ordens-servico/abertura')
      .send({
        cliente: {
          nome: 'Juliana C. Lima',
          cpfCnpj: '39053344705',
          email: 'juliana.lima@example.com',
        },
        veiculo: { placa: 'ghi5j67' },
        descricao: 'Verificação dos freios',
        servicos: [{ servicoId, quantidade: 1 }],
        pecasInsumos: [],
      })
      .expect(201);

    expect(primeiraOrdem.body).toMatchObject({
      status: 'RECEBIDA',
      codigoAcompanhamento: expect.any(String),
    });
    expect(segundaOrdem.body).toMatchObject({
      clienteId: primeiraOrdem.body.clienteId,
      veiculoId: primeiraOrdem.body.veiculoId,
      status: 'RECEBIDA',
      codigoAcompanhamento: expect.any(String),
    });

    await requisicaoAdministrativa()
      .get(`/api/clientes/${primeiraOrdem.body.clienteId}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          nome: 'Juliana Costa',
          email: 'juliana@example.com',
        });
      });

    await requisicao(aplicacao.getHttpServer())
      .get(
        `/api/acompanhamento/ordens-servico/${primeiraOrdem.body.identificador}`,
      )
      .set('X-Codigo-Acompanhamento', primeiraOrdem.body.codigoAcompanhamento)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          identificador: primeiraOrdem.body.identificador,
          descricao: 'Revisão preventiva',
          status: 'RECEBIDA',
          composicao: {
            servicos: [{ nome: 'Serviço Abertura', quantidade: 1 }],
            pecasInsumos: [{ nome: 'Peça Abertura', quantidade: 2 }],
          },
          orcamento: null,
        });
        expect(resposta.body).not.toHaveProperty('clienteId');
        expect(resposta.body).not.toHaveProperty('veiculoId');
        expect(resposta.body).not.toHaveProperty('codigoAcompanhamento');
      });

    await requisicao(aplicacao.getHttpServer())
      .get(
        `/api/acompanhamento/ordens-servico/${primeiraOrdem.body.identificador}`,
      )
      .set('X-Codigo-Acompanhamento', 'codigo-invalido')
      .expect(404);

    await requisicao(aplicacao.getHttpServer())
      .get(
        `/api/acompanhamento/ordens-servico/${primeiraOrdem.body.identificador}`,
      )
      .expect(404);

    await requisicaoAdministrativa()
      .get(`/api/ordens-servico/${primeiraOrdem.body.identificador}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).not.toHaveProperty('codigoAcompanhamento');
      });
  });

  it('desfaz cliente, veículo e OS quando a abertura falha na última gravação', async () => {
    const { servicoId, pecaInsumoId } =
      await cadastrarItensAbertura('Rollback');

    await servicoPrisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION falhar_item_abertura_teste()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.nome = 'Peça Rollback' THEN
          RAISE EXCEPTION 'Falha intencional ao gravar a composição';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await servicoPrisma.$executeRawUnsafe(`
      CREATE TRIGGER falhar_item_abertura_teste
      BEFORE INSERT ON itens_pecas_insumos_ordem
      FOR EACH ROW EXECUTE FUNCTION falhar_item_abertura_teste()
    `);
    await servicoPrisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION falhar_exclusao_veiculo_teste()
      RETURNS trigger AS $$
      BEGIN
        IF OLD.placa = 'TXA1B23' THEN
          RAISE EXCEPTION 'Falha intencional ao excluir veículo';
        END IF;
        RETURN OLD;
      END;
      $$ LANGUAGE plpgsql
    `);
    await servicoPrisma.$executeRawUnsafe(`
      CREATE TRIGGER falhar_exclusao_veiculo_teste
      BEFORE DELETE ON veiculos
      FOR EACH ROW EXECUTE FUNCTION falhar_exclusao_veiculo_teste()
    `);

    try {
      await requisicaoAdministrativa()
        .post('/api/ordens-servico/abertura')
        .send({
          cliente: {
            nome: 'Cliente Transação',
            cpfCnpj: '111.444.777-35',
            email: 'transacao@example.com',
          },
          veiculo: {
            placa: 'TXA1B23',
            marca: 'Toyota',
            modelo: 'Yaris',
            ano: 2025,
          },
          descricao: 'Abertura com falha',
          servicos: [{ servicoId, quantidade: 1 }],
          pecasInsumos: [{ pecaInsumoId, quantidade: 1 }],
        })
        .expect(500);

      await expect(
        servicoPrisma.cliente.findUnique({ where: { cpfCnpj: '11144477735' } }),
      ).resolves.toBeNull();
      await expect(
        servicoPrisma.veiculo.findUnique({ where: { placa: 'TXA1B23' } }),
      ).resolves.toBeNull();
      await expect(
        servicoPrisma.ordemServico.count({
          where: { descricao: 'Abertura com falha' },
        }),
      ).resolves.toBe(0);
    } finally {
      await servicoPrisma.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS falhar_item_abertura_teste ON itens_pecas_insumos_ordem',
      );
      await servicoPrisma.$executeRawUnsafe(
        'DROP FUNCTION IF EXISTS falhar_item_abertura_teste()',
      );
      await servicoPrisma.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS falhar_exclusao_veiculo_teste ON veiculos',
      );
      await servicoPrisma.$executeRawUnsafe(
        'DROP FUNCTION IF EXISTS falhar_exclusao_veiculo_teste()',
      );
    }
  });

  it('recusa abertura inválida sem gravar cliente e veículo', async () => {
    const { servicoId, pecaInsumoId } =
      await cadastrarItensAbertura('Recusada');
    const abrir = (alteracoes: object) =>
      requisicaoAdministrativa()
        .post('/api/ordens-servico/abertura')
        .send({
          cliente: {
            nome: 'Cliente Recusado',
            cpfCnpj: '258.147.369-09',
            email: 'recusado@example.com',
          },
          veiculo: {
            placa: 'REC1U23',
            marca: 'Fiat',
            modelo: 'Uno',
            ano: 2010,
          },
          descricao: 'Abertura recusada',
          servicos: [{ servicoId, quantidade: 1 }],
          pecasInsumos: [],
          ...alteracoes,
        });

    await abrir({
      cliente: { nome: 'Cliente sem e-mail', cpfCnpj: '258.147.369-09' },
    }).expect(400);
    await abrir({
      veiculo: { placa: 'REC1U23', marca: null, modelo: 'Uno', ano: 2010 },
    }).expect(400);
    await abrir({ servicos: [[]] }).expect(400);
    await abrir({
      servicos: [{ servicoId, quantidade: 2147483648 }],
    }).expect(400);
    await abrir({
      servicos: [{ servicoId: 'inexistente', quantidade: 1 }],
    }).expect(404);
    await abrir({
      pecasInsumos: [{ pecaInsumoId: 'inexistente', quantidade: 1 }],
    }).expect(404);
    await abrir({ pecasInsumos: [{ pecaInsumoId, quantidade: 11 }] })
      .expect(400)
      .expect((resposta) => {
        expect(resposta.body.mensagem).toBe(
          'Estoque insuficiente para PECA-RECUSADA',
        );
      });

    await expect(
      servicoPrisma.cliente.findUnique({ where: { cpfCnpj: '25814736909' } }),
    ).resolves.toBeNull();
    await expect(
      servicoPrisma.veiculo.findUnique({ where: { placa: 'REC1U23' } }),
    ).resolves.toBeNull();
  });

  it('leva a composição da abertura ao orçamento e baixa o estoque só na aprovação', async () => {
    const { servicoId, pecaInsumoId } = await cadastrarItensAbertura('Baixa');
    const respostaAbertura = await requisicaoAdministrativa()
      .post('/api/ordens-servico/abertura')
      .send({
        cliente: {
          nome: 'Cliente Baixa',
          cpfCnpj: '963.852.741-28',
          email: 'baixa@example.com',
        },
        veiculo: {
          placa: 'BAI1X23',
          marca: 'Fiat',
          modelo: 'Argo',
          ano: 2023,
        },
        descricao: 'Abertura com peças',
        servicos: [{ servicoId, quantidade: 1 }],
        pecasInsumos: [{ pecaInsumoId, quantidade: 2 }],
      })
      .expect(201);
    const caminhoOrdem = `/api/ordens-servico/${respostaAbertura.body.identificador}`;

    await requisicaoAdministrativa()
      .patch(`${caminhoOrdem}/acoes/INICIAR_DIAGNOSTICO`)
      .expect(200);
    await requisicaoAdministrativa()
      .post(`${caminhoOrdem}/orcamento`)
      .expect(201)
      .expect((resposta) => {
        expect(resposta.body.totalEmCentavos).toBe(15000);
      });
    expect(await consultarEstoque(pecaInsumoId)).toBe(10);

    await requisicaoAdministrativa()
      .patch(`${caminhoOrdem}/orcamento/decisao`)
      .send({ decisao: 'APROVAR' })
      .expect(200);
    expect(await consultarEstoque(pecaInsumoId)).toBe(8);
  });

  it('reutiliza o mesmo cliente e veículo em aberturas concorrentes', async () => {
    const { servicoId } = await cadastrarItensAbertura('Concorrente');
    const abrir = (descricao: string) =>
      requisicaoAdministrativa()
        .post('/api/ordens-servico/abertura')
        .send({
          cliente: {
            nome: 'Cliente Concorrente',
            cpfCnpj: '741.852.963-55',
            email: 'concorrente@example.com',
          },
          veiculo: {
            placa: 'RTX4B26',
            marca: 'Honda',
            modelo: 'City',
            ano: 2025,
          },
          descricao,
          servicos: [{ servicoId, quantidade: 1 }],
          pecasInsumos: [],
        });
    const respostas = await Promise.all([
      abrir('Abertura concorrente 1'),
      abrir('Abertura concorrente 2'),
    ]);

    expect(respostas.map((resposta) => resposta.status).sort()).toEqual([
      201, 201,
    ]);
    expect(respostas[0].body.clienteId).toBe(respostas[1].body.clienteId);
    expect(respostas[0].body.veiculoId).toBe(respostas[1].body.veiculoId);
  });

  it('consulta o status da ordem de serviço em cada etapa do atendimento', async () => {
    const { servicoId } = await cadastrarItensAbertura('Status');
    const respostaAbertura = await requisicaoAdministrativa()
      .post('/api/ordens-servico/abertura')
      .send({
        cliente: {
          nome: 'Cliente Status',
          cpfCnpj: '852.741.963-73',
          email: 'status@example.com',
        },
        veiculo: {
          placa: 'STA1T23',
          marca: 'Fiat',
          modelo: 'Pulse',
          ano: 2024,
        },
        descricao: 'Revisão com consulta de status',
        servicos: [{ servicoId, quantidade: 1 }],
        pecasInsumos: [],
      })
      .expect(201);
    const { identificador } = respostaAbertura.body;
    const caminhoOrdem = `/api/ordens-servico/${identificador}`;
    const conferirStatus = async (status: string) => {
      const detalhe = await requisicaoAdministrativa()
        .get(caminhoOrdem)
        .expect(200);
      await requisicaoAdministrativa()
        .get(`${caminhoOrdem}/status`)
        .expect(200)
        .expect({
          identificador,
          status,
          atualizadoEm: detalhe.body.atualizadoEm,
        });
    };

    await conferirStatus('RECEBIDA');

    await requisicaoAdministrativa()
      .patch(`${caminhoOrdem}/acoes/INICIAR_DIAGNOSTICO`)
      .expect(200);
    await conferirStatus('EM_DIAGNOSTICO');

    await requisicaoAdministrativa()
      .post(`${caminhoOrdem}/orcamento`)
      .expect(201);
    await conferirStatus('AGUARDANDO_APROVACAO');

    await requisicaoAdministrativa()
      .patch(`${caminhoOrdem}/orcamento/decisao`)
      .send({ decisao: 'APROVAR' })
      .expect(200);
    await conferirStatus('EM_EXECUCAO');

    await requisicaoAdministrativa()
      .patch(`${caminhoOrdem}/acoes/FINALIZAR`)
      .expect(200);
    await conferirStatus('FINALIZADA');

    await requisicaoAdministrativa()
      .patch(`${caminhoOrdem}/acoes/ENTREGAR`)
      .expect(200);
    await conferirStatus('ENTREGUE');
  });

  it('recusa consulta de status sem token ou de ordem inexistente', async () => {
    const caminho = '/api/ordens-servico/ordem-inexistente/status';

    await requisicao(aplicacao.getHttpServer()).get(caminho).expect(401);
    await requisicaoAdministrativa()
      .get(caminho)
      .expect(404)
      .expect((resposta) => {
        expect(resposta.body.mensagem).toBe('Ordem de serviço não encontrada');
      });
  });

  it('cadastra, lista, atualiza, consulta e exclui um serviço', async () => {
    const respostaCriacao = await requisicaoAdministrativa()
      .post('/api/servicos')
      .send({
        nome: 'Troca de óleo',
        descricao: 'Substituição do óleo e do filtro',
        precoEmCentavos: 15000,
      })
      .expect(201);

    expect(respostaCriacao.body).toMatchObject({
      nome: 'Troca de óleo',
      descricao: 'Substituição do óleo e do filtro',
      precoEmCentavos: 15000,
    });

    await requisicaoAdministrativa()
      .post('/api/servicos')
      .send({ nome: 'Troca de óleo', precoEmCentavos: 16000 })
      .expect(409);

    await requisicaoAdministrativa()
      .get('/api/servicos')
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              identificador: respostaCriacao.body.identificador,
              nome: 'Troca de óleo',
            }),
          ]),
        );
      });

    await requisicaoAdministrativa()
      .patch(`/api/servicos/${respostaCriacao.body.identificador}`)
      .send({ precoEmCentavos: 17500 })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.precoEmCentavos).toBe(17500);
      });

    await requisicaoAdministrativa()
      .patch(`/api/servicos/${respostaCriacao.body.identificador}`)
      .send({})
      .expect(400);

    await requisicaoAdministrativa()
      .get(`/api/servicos/${respostaCriacao.body.identificador}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          identificador: respostaCriacao.body.identificador,
          nome: 'Troca de óleo',
          precoEmCentavos: 17500,
        });
      });

    await requisicaoAdministrativa()
      .delete(`/api/servicos/${respostaCriacao.body.identificador}`)
      .expect(204);

    await requisicaoAdministrativa()
      .get(`/api/servicos/${respostaCriacao.body.identificador}`)
      .expect(404);
  });

  it('rejeita serviço com preço negativo', async () => {
    await requisicaoAdministrativa()
      .post('/api/servicos')
      .send({ nome: 'Alinhamento', precoEmCentavos: -1 })
      .expect(400);
  });

  it('gerencia peças e insumos com movimentação de estoque', async () => {
    const respostaCriacao = await requisicaoAdministrativa()
      .post('/api/pecas-insumos')
      .send({
        codigo: 'OLEO-5W30',
        nome: 'Óleo 5W30',
        descricao: 'Embalagem de um litro',
        precoUnitarioEmCentavos: 4500,
        quantidadeEstoque: 10,
      })
      .expect(201);

    expect(respostaCriacao.body).toMatchObject({
      codigo: 'OLEO-5W30',
      nome: 'Óleo 5W30',
      precoUnitarioEmCentavos: 4500,
      quantidadeEstoque: 10,
    });

    await requisicaoAdministrativa()
      .post('/api/pecas-insumos')
      .send({
        codigo: 'oleo-5w30',
        nome: 'Óleo concorrente',
        precoUnitarioEmCentavos: 4000,
        quantidadeEstoque: 1,
      })
      .expect(409);

    await requisicaoAdministrativa()
      .get('/api/pecas-insumos')
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              identificador: respostaCriacao.body.identificador,
              codigo: 'OLEO-5W30',
            }),
          ]),
        );
      });

    await requisicaoAdministrativa()
      .patch(`/api/pecas-insumos/${respostaCriacao.body.identificador}`)
      .send({ nome: 'Óleo sintético 5W30', precoUnitarioEmCentavos: 5000 })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          nome: 'Óleo sintético 5W30',
          precoUnitarioEmCentavos: 5000,
        });
      });

    await requisicaoAdministrativa()
      .patch(`/api/pecas-insumos/${respostaCriacao.body.identificador}/estoque`)
      .send({ tipo: 'ENTRADA', quantidade: 5 })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.quantidadeEstoque).toBe(15);
      });

    await requisicaoAdministrativa()
      .patch(`/api/pecas-insumos/${respostaCriacao.body.identificador}/estoque`)
      .send({ tipo: 'SAIDA', quantidade: 4 })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.quantidadeEstoque).toBe(11);
      });

    await requisicaoAdministrativa()
      .patch(`/api/pecas-insumos/${respostaCriacao.body.identificador}/estoque`)
      .send({ tipo: 'SAIDA', quantidade: 12 })
      .expect(400);

    await requisicaoAdministrativa()
      .get(`/api/pecas-insumos/${respostaCriacao.body.identificador}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          identificador: respostaCriacao.body.identificador,
          quantidadeEstoque: 11,
        });
      });

    await requisicaoAdministrativa()
      .delete(`/api/pecas-insumos/${respostaCriacao.body.identificador}`)
      .expect(204);

    await requisicaoAdministrativa()
      .get(`/api/pecas-insumos/${respostaCriacao.body.identificador}`)
      .expect(404);
  });

  it('define e consulta a composição da ordem de serviço', async () => {
    const respostaCliente = await requisicaoAdministrativa()
      .post('/api/clientes')
      .send({ nome: 'Paulo Mendes', cpfCnpj: '168.995.350-09' })
      .expect(201);

    const respostaVeiculo = await requisicaoAdministrativa()
      .post('/api/veiculos')
      .send({
        clienteId: respostaCliente.body.identificador,
        placa: 'JKL6M78',
        marca: 'Volkswagen',
        modelo: 'Polo',
        ano: 2022,
      })
      .expect(201);

    const respostaOrdem = await requisicaoAdministrativa()
      .post('/api/ordens-servico')
      .send({
        clienteId: respostaCliente.body.identificador,
        veiculoId: respostaVeiculo.body.identificador,
        descricao: 'Diagnóstico para orçamento',
      })
      .expect(201);

    const respostaServico = await requisicaoAdministrativa()
      .post('/api/servicos')
      .send({ nome: 'Balanceamento completo', precoEmCentavos: 8000 })
      .expect(201);

    const respostaPeca = await requisicaoAdministrativa()
      .post('/api/pecas-insumos')
      .send({
        codigo: 'PASTILHA-FREIO-TESTE',
        nome: 'Pastilha de freio',
        precoUnitarioEmCentavos: 12000,
        quantidadeEstoque: 5,
      })
      .expect(201);

    await requisicaoAdministrativa()
      .patch(
        `/api/ordens-servico/${respostaOrdem.body.identificador}/acoes/INICIAR_DIAGNOSTICO`,
      )
      .expect(200);

    await requisicaoAdministrativa()
      .put(`/api/ordens-servico/${respostaOrdem.body.identificador}/composicao`)
      .send({
        servicos: [
          { servicoId: respostaServico.body.identificador, quantidade: 2 },
        ],
        pecasInsumos: [
          { pecaInsumoId: respostaPeca.body.identificador, quantidade: 2 },
        ],
      })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          ordemServicoId: respostaOrdem.body.identificador,
          subtotalServicosEmCentavos: 16000,
          subtotalPecasInsumosEmCentavos: 24000,
          totalEmCentavos: 40000,
        });
      });

    await requisicaoAdministrativa()
      .get(`/api/ordens-servico/${respostaOrdem.body.identificador}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.composicao).toMatchObject({
          totalEmCentavos: 40000,
          servicos: [
            expect.objectContaining({
              servicoId: respostaServico.body.identificador,
              nome: 'Balanceamento completo',
              quantidade: 2,
              subtotalEmCentavos: 16000,
            }),
          ],
          pecasInsumos: [
            expect.objectContaining({
              pecaInsumoId: respostaPeca.body.identificador,
              codigo: 'PASTILHA-FREIO-TESTE',
              quantidade: 2,
              subtotalEmCentavos: 24000,
            }),
          ],
        });
      });

    await requisicaoAdministrativa()
      .delete(`/api/servicos/${respostaServico.body.identificador}`)
      .expect(409);
    await requisicaoAdministrativa()
      .delete(`/api/pecas-insumos/${respostaPeca.body.identificador}`)
      .expect(409);
  });

  it('gera e envia orçamento calculado automaticamente', async () => {
    const respostaCliente = await requisicaoAdministrativa()
      .post('/api/clientes')
      .send({ nome: 'Empresa de Teste', cpfCnpj: '04.252.011/0001-10' })
      .expect(201);

    const respostaVeiculo = await requisicaoAdministrativa()
      .post('/api/veiculos')
      .send({
        clienteId: respostaCliente.body.identificador,
        placa: 'MNO7P89',
        marca: 'Fiat',
        modelo: 'Strada',
        ano: 2023,
      })
      .expect(201);

    const respostaOrdem = await requisicaoAdministrativa()
      .post('/api/ordens-servico')
      .send({
        clienteId: respostaCliente.body.identificador,
        veiculoId: respostaVeiculo.body.identificador,
        descricao: 'Preparação do orçamento automático',
      })
      .expect(201);

    const respostaServico = await requisicaoAdministrativa()
      .post('/api/servicos')
      .send({ nome: 'Revisão elétrica completa', precoEmCentavos: 10000 })
      .expect(201);

    const respostaPeca = await requisicaoAdministrativa()
      .post('/api/pecas-insumos')
      .send({
        codigo: 'BATERIA-TESTE',
        nome: 'Bateria de teste',
        precoUnitarioEmCentavos: 5000,
        quantidadeEstoque: 10,
      })
      .expect(201);

    await requisicaoAdministrativa()
      .patch(
        `/api/ordens-servico/${respostaOrdem.body.identificador}/acoes/INICIAR_DIAGNOSTICO`,
      )
      .expect(200);

    await requisicaoAdministrativa()
      .put(`/api/ordens-servico/${respostaOrdem.body.identificador}/composicao`)
      .send({
        servicos: [
          { servicoId: respostaServico.body.identificador, quantidade: 1 },
        ],
        pecasInsumos: [
          { pecaInsumoId: respostaPeca.body.identificador, quantidade: 3 },
        ],
      })
      .expect(200);

    await requisicaoAdministrativa()
      .post(`/api/ordens-servico/${respostaOrdem.body.identificador}/orcamento`)
      .expect(201)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          ordemServicoId: respostaOrdem.body.identificador,
          subtotalServicosEmCentavos: 10000,
          subtotalPecasInsumosEmCentavos: 15000,
          totalEmCentavos: 25000,
          situacao: 'PENDENTE',
        });
      });

    await requisicaoAdministrativa()
      .get(`/api/ordens-servico/${respostaOrdem.body.identificador}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          status: 'AGUARDANDO_APROVACAO',
          orcamento: {
            totalEmCentavos: 25000,
            situacao: 'PENDENTE',
          },
        });
      });
  });

  it('aprova orçamento, inicia execução e baixa o estoque', async () => {
    const dados = await prepararOrcamentoParaDecisao({
      sufixo: 'APROVA',
      cpfCnpj: '24681357928',
      placa: 'QRS1T23',
      quantidadeEstoque: 5,
      quantidadeOrcamento: 2,
    });

    await requisicaoAdministrativa()
      .patch(`/api/ordens-servico/${dados.ordemServicoId}/orcamento/decisao`)
      .send({ decisao: 'APROVAR' })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          ordemServico: { status: 'EM_EXECUCAO' },
          orcamento: { situacao: 'APROVADO' },
        });
      });

    await requisicaoAdministrativa()
      .get(`/api/pecas-insumos/${dados.pecaInsumoId}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.quantidadeEstoque).toBe(3);
      });
  });

  it('permite ao cliente decidir apenas o orçamento vinculado ao código privado', async () => {
    const dados = await prepararOrcamentoParaDecisao({
      sufixo: 'CLIENTE-PUBLICO',
      cpfCnpj: '86420975310',
      placa: 'PUB1C23',
      quantidadeEstoque: 5,
      quantidadeOrcamento: 2,
    });
    const outrosDados = await prepararOrcamentoParaDecisao({
      sufixo: 'OUTRO-CLIENTE-PUBLICO',
      cpfCnpj: '70814296378',
      placa: 'OUT2R34',
      quantidadeEstoque: 4,
      quantidadeOrcamento: 2,
    });

    const caminho = `/api/acompanhamento/ordens-servico/${dados.ordemServicoId}/orcamento/decisao`;

    await requisicao(aplicacao.getHttpServer())
      .patch(caminho)
      .set('X-Codigo-Acompanhamento', 'codigo-invalido')
      .send({ decisao: 'APROVAR' })
      .expect(404);

    await requisicao(aplicacao.getHttpServer())
      .patch(caminho)
      .set('X-Codigo-Acompanhamento', outrosDados.codigoAcompanhamento)
      .send({ decisao: 'APROVAR' })
      .expect(404);

    await requisicao(aplicacao.getHttpServer())
      .patch(caminho)
      .set('X-Codigo-Acompanhamento', dados.codigoAcompanhamento)
      .send({ decisao: 'APROVAR' })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          identificador: dados.ordemServicoId,
          status: 'EM_EXECUCAO',
          orcamento: { situacao: 'APROVADO' },
        });
        expect(resposta.body).not.toHaveProperty('clienteId');
        expect(resposta.body).not.toHaveProperty('veiculoId');
        expect(resposta.body).not.toHaveProperty('codigoAcompanhamento');
      });

    await requisicao(aplicacao.getHttpServer())
      .patch(
        `/api/acompanhamento/ordens-servico/${outrosDados.ordemServicoId}/orcamento/decisao`,
      )
      .set('X-Codigo-Acompanhamento', outrosDados.codigoAcompanhamento)
      .send({ decisao: 'REJEITAR' })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          identificador: outrosDados.ordemServicoId,
          status: 'EM_DIAGNOSTICO',
          orcamento: { situacao: 'REJEITADO' },
        });
        expect(resposta.body).not.toHaveProperty('clienteId');
        expect(resposta.body).not.toHaveProperty('veiculoId');
      });

    await requisicaoAdministrativa()
      .get(`/api/pecas-insumos/${dados.pecaInsumoId}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.quantidadeEstoque).toBe(3);
      });

    await requisicaoAdministrativa()
      .get(`/api/pecas-insumos/${outrosDados.pecaInsumoId}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.quantidadeEstoque).toBe(4);
      });
  });

  it('rejeita orçamento sem baixar estoque e retorna ao diagnóstico', async () => {
    const dados = await prepararOrcamentoParaDecisao({
      sufixo: 'REJEITA',
      cpfCnpj: '13579246828',
      placa: 'UVW4X56',
      quantidadeEstoque: 4,
      quantidadeOrcamento: 2,
    });

    await requisicaoAdministrativa()
      .patch(`/api/ordens-servico/${dados.ordemServicoId}/orcamento/decisao`)
      .send({ decisao: 'REJEITAR' })
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          ordemServico: { status: 'EM_DIAGNOSTICO' },
          orcamento: { situacao: 'REJEITADO' },
        });
      });

    await requisicaoAdministrativa()
      .get(`/api/pecas-insumos/${dados.pecaInsumoId}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.quantidadeEstoque).toBe(4);
      });
  });

  it('mantém orçamento e OS inalterados quando falta estoque', async () => {
    const dados = await prepararOrcamentoParaDecisao({
      sufixo: 'SEM-ESTOQUE',
      cpfCnpj: '98765432100',
      placa: 'YZA7B89',
      quantidadeEstoque: 1,
      quantidadeOrcamento: 1,
    });

    await requisicaoAdministrativa()
      .patch(`/api/pecas-insumos/${dados.pecaInsumoId}/estoque`)
      .send({ tipo: 'SAIDA', quantidade: 1 })
      .expect(200);

    await requisicaoAdministrativa()
      .patch(`/api/ordens-servico/${dados.ordemServicoId}/orcamento/decisao`)
      .send({ decisao: 'APROVAR' })
      .expect(400);

    await requisicaoAdministrativa()
      .get(`/api/ordens-servico/${dados.ordemServicoId}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toMatchObject({
          status: 'AGUARDANDO_APROVACAO',
          orcamento: { situacao: 'PENDENTE' },
        });
      });

    await requisicaoAdministrativa()
      .patch(`/api/ordens-servico/${dados.ordemServicoId}/acoes/APROVAR`)
      .expect(400);
  });

  it('aceita apenas uma de duas aprovações concorrentes', async () => {
    const dados = await prepararOrcamentoParaDecisao({
      sufixo: 'CONCORRENTE-APROVA',
      cpfCnpj: '31415926590',
      placa: 'CDE1F23',
      quantidadeEstoque: 5,
      quantidadeOrcamento: 2,
    });

    const decidir = () =>
      requisicaoAdministrativa()
        .patch(`/api/ordens-servico/${dados.ordemServicoId}/orcamento/decisao`)
        .send({ decisao: 'APROVAR' });
    const respostas = await Promise.all([decidir(), decidir()]);

    expect(respostas.map((resposta) => resposta.status).sort()).toEqual([
      200, 400,
    ]);
    await requisicaoAdministrativa()
      .get(`/api/pecas-insumos/${dados.pecaInsumoId}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.quantidadeEstoque).toBe(3);
      });
  });

  it('mantém decisão e estoque consistentes em aprovação e rejeição concorrentes', async () => {
    const dados = await prepararOrcamentoParaDecisao({
      sufixo: 'CONCORRENTE-MISTA',
      cpfCnpj: '27182818205',
      placa: 'FGH4J56',
      quantidadeEstoque: 5,
      quantidadeOrcamento: 2,
    });
    const decidir = (decisao: 'APROVAR' | 'REJEITAR') =>
      requisicaoAdministrativa()
        .patch(`/api/ordens-servico/${dados.ordemServicoId}/orcamento/decisao`)
        .send({ decisao });

    const respostas = await Promise.all([
      decidir('APROVAR'),
      decidir('REJEITAR'),
    ]);
    expect(respostas.map((resposta) => resposta.status).sort()).toEqual([
      200, 400,
    ]);

    const respostaOrdem = await requisicaoAdministrativa()
      .get(`/api/ordens-servico/${dados.ordemServicoId}`)
      .expect(200);
    const respostaPeca = await requisicaoAdministrativa()
      .get(`/api/pecas-insumos/${dados.pecaInsumoId}`)
      .expect(200);
    if (respostaOrdem.body.orcamento.situacao === 'APROVADO') {
      expect(respostaOrdem.body.status).toBe('EM_EXECUCAO');
      expect(respostaPeca.body.quantidadeEstoque).toBe(3);
    } else {
      expect(respostaOrdem.body.orcamento.situacao).toBe('REJEITADO');
      expect(respostaOrdem.body.status).toBe('EM_DIAGNOSTICO');
      expect(respostaPeca.body.quantidadeEstoque).toBe(5);
    }
  });

  it('mantém composição e orçamento na mesma versão durante concorrência', async () => {
    const respostaCliente = await requisicaoAdministrativa()
      .post('/api/clientes')
      .send({ nome: 'Cliente Versão', cpfCnpj: '16180339805' })
      .expect(201);
    const respostaVeiculo = await requisicaoAdministrativa()
      .post('/api/veiculos')
      .send({
        clienteId: respostaCliente.body.identificador,
        placa: 'JKL1M23',
        marca: 'Honda',
        modelo: 'Fit',
        ano: 2020,
      })
      .expect(201);
    const respostaOrdem = await requisicaoAdministrativa()
      .post('/api/ordens-servico')
      .send({
        clienteId: respostaCliente.body.identificador,
        veiculoId: respostaVeiculo.body.identificador,
        descricao: 'Teste de versão do orçamento',
      })
      .expect(201);
    const respostaServico = await requisicaoAdministrativa()
      .post('/api/servicos')
      .send({ nome: 'Serviço versionado', precoEmCentavos: 9000 })
      .expect(201);
    await requisicaoAdministrativa()
      .patch(
        `/api/ordens-servico/${respostaOrdem.body.identificador}/acoes/INICIAR_DIAGNOSTICO`,
      )
      .expect(200);
    const definirComposicao = (quantidade: number) =>
      requisicaoAdministrativa()
        .put(
          `/api/ordens-servico/${respostaOrdem.body.identificador}/composicao`,
        )
        .send({
          servicos: [
            { servicoId: respostaServico.body.identificador, quantidade },
          ],
          pecasInsumos: [],
        });
    await definirComposicao(1).expect(200);

    let liberarBloqueio: () => void = () => {};
    let sinalizarBloqueio: () => void = () => {};
    const bloqueioAdquirido = new Promise<void>((resolver) => {
      sinalizarBloqueio = resolver;
    });
    const aguardarLiberacao = new Promise<void>((resolver) => {
      liberarBloqueio = resolver;
    });
    const transacaoBloqueio = servicoPrisma.$transaction(async (transacao) => {
      await transacao.$queryRawUnsafe(
        'SELECT identificador FROM ordens_servico WHERE identificador = $1 FOR UPDATE',
        respostaOrdem.body.identificador,
      );
      sinalizarBloqueio();
      await aguardarLiberacao;
    });
    await bloqueioAdquirido;

    const envio = requisicaoAdministrativa()
      .post(`/api/ordens-servico/${respostaOrdem.body.identificador}/orcamento`)
      .then((resposta) => resposta);
    const alteracao = definirComposicao(2).then((resposta) => resposta);
    await new Promise((resolver) => setTimeout(resolver, 100));
    liberarBloqueio();
    const [respostaEnvio] = await Promise.all([
      envio,
      alteracao,
      transacaoBloqueio,
    ]);
    expect(respostaEnvio.status).toBe(201);

    await requisicaoAdministrativa()
      .get(`/api/ordens-servico/${respostaOrdem.body.identificador}`)
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body.orcamento.totalEmCentavos).toBe(
          resposta.body.composicao.totalEmCentavos,
        );
      });
  });

  it('calcula o tempo médio apenas com ordens finalizadas e protege o indicador', async () => {
    await requisicao(aplicacao.getHttpServer())
      .get('/api/indicadores/tempo-medio-servicos')
      .expect(401);

    const cliente = await servicoPrisma.cliente.create({
      data: { nome: 'Cliente Indicadores', cpfCnpj: '11222333000181' },
    });
    const veiculo = await servicoPrisma.veiculo.create({
      data: {
        clienteId: cliente.identificador,
        placa: 'TEM5P67',
        marca: 'Fiat',
        modelo: 'Cronos',
        ano: 2023,
      },
    });
    const servico = await servicoPrisma.servico.create({
      data: {
        nome: 'Serviço para indicador',
        precoEmCentavos: 12000,
      },
    });
    const criarOrdemComServico = async (dados: {
      codigoAcompanhamento: string;
      status: 'FINALIZADA' | 'ENTREGUE' | 'EM_EXECUCAO';
      inicioExecucaoEm: Date;
      finalizadoEm: Date | null;
      nomeServico: string;
    }) => {
      const ordemServico = await servicoPrisma.ordemServico.create({
        data: {
          clienteId: cliente.identificador,
          veiculoId: veiculo.identificador,
          codigoAcompanhamento: dados.codigoAcompanhamento,
          descricao: 'Medição do indicador',
          status: dados.status,
          inicioExecucaoEm: dados.inicioExecucaoEm,
          finalizadoEm: dados.finalizadoEm,
        },
      });
      await servicoPrisma.itemServicoOrdem.create({
        data: {
          ordemServicoId: ordemServico.identificador,
          servicoId: servico.identificador,
          nome: dados.nomeServico,
          precoUnitarioEmCentavos: servico.precoEmCentavos,
          quantidade: 1,
        },
      });
    };

    await criarOrdemComServico({
      codigoAcompanhamento: 'INDICADOR-FINALIZADA',
      status: 'FINALIZADA',
      inicioExecucaoEm: new Date('2026-10-28T08:00:00.000Z'),
      finalizadoEm: new Date('2026-10-28T09:00:00.000Z'),
      nomeServico: 'Serviço para indicador',
    });
    await servicoPrisma.servico.update({
      where: { identificador: servico.identificador },
      data: { nome: 'Serviço renomeado para indicador' },
    });
    await criarOrdemComServico({
      codigoAcompanhamento: 'INDICADOR-ENTREGUE',
      status: 'ENTREGUE',
      inicioExecucaoEm: new Date('2026-10-28T10:00:00.000Z'),
      finalizadoEm: new Date('2026-10-28T12:00:00.000Z'),
      nomeServico: 'Serviço renomeado para indicador',
    });
    await criarOrdemComServico({
      codigoAcompanhamento: 'INDICADOR-EM-EXECUCAO',
      status: 'EM_EXECUCAO',
      inicioExecucaoEm: new Date('2026-10-28T13:00:00.000Z'),
      finalizadoEm: null,
      nomeServico: 'Serviço renomeado para indicador',
    });

    await requisicaoAdministrativa()
      .get('/api/indicadores/tempo-medio-servicos')
      .expect(200)
      .expect((resposta) => {
        expect(resposta.body).toContainEqual({
          servicoId: servico.identificador,
          nome: 'Serviço renomeado para indicador',
          quantidadeOrdens: 2,
          tempoMedioExecucaoEmSegundos: 5400,
        });
      });
  });
});
