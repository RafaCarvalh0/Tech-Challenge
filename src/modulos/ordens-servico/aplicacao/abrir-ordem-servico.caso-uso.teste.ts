import {
  ErroConflito,
  ErroValidacao,
} from "../../../compartilhado/dominio/erros";
import { RepositorioCliente } from "../../clientes/aplicacao/cliente.repositorio";
import { Cliente } from "../../clientes/dominio/cliente";
import { RepositorioPecaInsumo } from "../../pecas-insumos/aplicacao/peca-insumo.repositorio";
import { PecaInsumo } from "../../pecas-insumos/dominio/peca-insumo";
import { RepositorioServico } from "../../servicos/aplicacao/servico.repositorio";
import { Servico } from "../../servicos/dominio/servico";
import { RepositorioVeiculo } from "../../veiculos/aplicacao/veiculo.repositorio";
import { Veiculo } from "../../veiculos/dominio/veiculo";
import { ComposicaoOrdemServico } from "../dominio/composicao-ordem-servico";
import { OrdemServico } from "../dominio/ordem-servico";
import { CasoUsoAbrirOrdemServico } from "./abrir-ordem-servico.caso-uso";
import { RepositorioOrdemServico } from "./ordem-servico.repositorio";
import { RepositoriosTransacao, UnidadeTrabalho } from "./unidade-trabalho";

const instante = new Date("2026-10-27T12:00:00.000Z");

const alinhamento = Servico.restaurar({
  identificador: "servico-1",
  nome: "Alinhamento",
  descricao: null,
  precoEmCentavos: 8000,
  criadoEm: instante,
  atualizadoEm: instante,
});

const filtroOleo = PecaInsumo.restaurar({
  identificador: "peca-1",
  codigo: "FILTRO-1",
  nome: "Filtro de óleo",
  descricao: null,
  precoUnitarioEmCentavos: 2500,
  quantidadeEstoque: 5,
  criadoEm: instante,
  atualizadoEm: instante,
});

class UnidadeTrabalhoEmMemoria implements UnidadeTrabalho {
  ordensServico: OrdemServico[] = [];
  composicoes: ComposicaoOrdemServico[] = [];

  constructor(
    public clientes: Cliente[] = [],
    public veiculos: Veiculo[] = [],
    private readonly falharAoSalvarComposicao = false,
  ) {}

  async executar<T>(
    operacao: (repositorios: RepositoriosTransacao) => Promise<T>,
  ): Promise<T> {
    const clientes = [...this.clientes];
    const veiculos = [...this.veiculos];
    const ordensServico = [...this.ordensServico];
    const composicoes = [...this.composicoes];

    const resultado = await operacao({
      clientes: {
        buscarPorCpfCnpj: async (cpfCnpj) =>
          clientes.find((item) => item.cpfCnpj.valor === cpfCnpj) ?? null,
        salvar: async (cliente) => {
          clientes.push(cliente);
        },
        atualizar: async (cliente) => {
          const indice = clientes.findIndex(
            (item) => item.identificador === cliente.identificador,
          );
          clientes[indice] = cliente;
        },
      } as RepositorioCliente,
      veiculos: {
        buscarPorPlaca: async (placa) =>
          veiculos.find((item) => item.placa.valor === placa) ?? null,
        salvar: async (veiculo) => {
          veiculos.push(veiculo);
        },
      } as RepositorioVeiculo,
      servicos: {
        buscarPorId: async () => alinhamento,
      } as unknown as RepositorioServico,
      pecasInsumos: {
        buscarPorId: async () => filtroOleo,
      } as unknown as RepositorioPecaInsumo,
      ordensServico: {
        salvar: async (ordemServico) => {
          ordensServico.push(ordemServico);
        },
      } as RepositorioOrdemServico,
      composicoes: {
        salvar: async (composicao) => {
          if (this.falharAoSalvarComposicao) {
            throw new Error("Falha simulada no banco");
          }
          composicoes.push(composicao);
        },
      },
    });

    Object.assign(this, { clientes, veiculos, ordensServico, composicoes });
    return resultado;
  }
}

function criarCliente(email: string | null = "maria@example.com"): Cliente {
  return Cliente.restaurar({
    identificador: "cliente-1",
    nome: "Maria da Silva",
    cpfCnpj: "52998224725",
    email,
    criadoEm: instante,
  });
}

function criarVeiculo(clienteId = "cliente-1"): Veiculo {
  return Veiculo.restaurar({
    identificador: "veiculo-1",
    clienteId,
    placa: "ABC1D23",
    marca: "Honda",
    modelo: "Civic",
    ano: 2022,
    criadoEm: instante,
  });
}

describe("Abertura da ordem de serviço", () => {
  const entradaBase = {
    cliente: {
      nome: "Maria S. Souza",
      cpfCnpj: "529.982.247-25",
      email: "maria.souza@example.com",
    },
    veiculo: { placa: "abc1d23" },
    descricao: "Troca de óleo",
    servicos: [{ servicoId: "servico-1", quantidade: 1 }],
    pecasInsumos: [{ pecaInsumoId: "peca-1", quantidade: 2 }],
  };
  const entradaVeiculoNovo = {
    ...entradaBase,
    veiculo: {
      placa: "BRA2E19",
      marca: "Toyota",
      modelo: "Corolla",
      ano: 2024,
    },
  };

  it("reutiliza cliente e veículo cadastrados sem sobrescrever nome e e-mail", async () => {
    const unidadeTrabalho = new UnidadeTrabalhoEmMemoria(
      [criarCliente()],
      [criarVeiculo()],
    );
    const casoUso = new CasoUsoAbrirOrdemServico(unidadeTrabalho);
    const resultado = await casoUso.executar(entradaBase);
    expect(resultado).toMatchObject({
      clienteId: "cliente-1",
      veiculoId: "veiculo-1",
      status: "RECEBIDA",
      codigoAcompanhamento: expect.any(String),
    });
    expect(unidadeTrabalho.ordensServico).toHaveLength(1);
    expect(unidadeTrabalho.clientes).toEqual([criarCliente()]);
    expect(unidadeTrabalho.veiculos).toHaveLength(1);
  });

  it("cadastra cliente, veículo e composição durante a abertura", async () => {
    const unidadeTrabalho = new UnidadeTrabalhoEmMemoria();
    const casoUso = new CasoUsoAbrirOrdemServico(unidadeTrabalho);
    const resultado = await casoUso.executar(entradaVeiculoNovo);
    const [cliente] = unidadeTrabalho.clientes;
    const [veiculo] = unidadeTrabalho.veiculos;
    const [composicao] = unidadeTrabalho.composicoes;
    expect(cliente.email?.valor).toBe("maria.souza@example.com");
    expect(resultado.clienteId).toBe(cliente.identificador);
    expect(veiculo.clienteId).toBe(cliente.identificador);
    expect(resultado.veiculoId).toBe(veiculo.identificador);
    expect(composicao.ordemServicoId).toBe(resultado.identificador);
    expect(composicao.totalEmCentavos).toBe(13000);
  });

  it("cadastra veículo novo para cliente já cadastrado", async () => {
    const unidadeTrabalho = new UnidadeTrabalhoEmMemoria([criarCliente()]);
    await new CasoUsoAbrirOrdemServico(unidadeTrabalho).executar(
      entradaVeiculoNovo,
    );
    expect(unidadeTrabalho.clientes).toHaveLength(1);
    expect(unidadeTrabalho.veiculos).toEqual([
      expect.objectContaining({ clienteId: "cliente-1" }),
    ]);
  });

  it("completa o e-mail do cliente que ainda não tem", async () => {
    const unidadeTrabalho = new UnidadeTrabalhoEmMemoria(
      [criarCliente(null)],
      [criarVeiculo()],
    );
    await new CasoUsoAbrirOrdemServico(unidadeTrabalho).executar(entradaBase);
    expect(unidadeTrabalho.clientes).toEqual([
      criarCliente("maria.souza@example.com"),
    ]);
  });

  it("rejeita veículo pertencente a outro cliente", async () => {
    const casoUso = new CasoUsoAbrirOrdemServico(
      new UnidadeTrabalhoEmMemoria(
        [criarCliente()],
        [criarVeiculo("outro-cliente")],
      ),
    );
    await expect(casoUso.executar(entradaBase)).rejects.toThrow(ErroConflito);
  });

  it("exige dados completos para cadastrar veículo novo", async () => {
    const casoUso = new CasoUsoAbrirOrdemServico(
      new UnidadeTrabalhoEmMemoria([criarCliente()]),
    );
    await expect(casoUso.executar(entradaBase)).rejects.toThrow(ErroValidacao);
  });

  it("exige ao menos um serviço", async () => {
    const casoUso = new CasoUsoAbrirOrdemServico(
      new UnidadeTrabalhoEmMemoria([criarCliente()], [criarVeiculo()]),
    );
    await expect(
      casoUso.executar({ ...entradaBase, servicos: [] }),
    ).rejects.toThrow("Informe ao menos um serviço");
  });

  it("não persiste cliente, veículo nem OS quando a gravação falha", async () => {
    const unidadeTrabalho = new UnidadeTrabalhoEmMemoria([], [], true);
    const casoUso = new CasoUsoAbrirOrdemServico(unidadeTrabalho);
    await expect(casoUso.executar(entradaVeiculoNovo)).rejects.toThrow(
      "Falha simulada no banco",
    );
    expect(unidadeTrabalho.clientes).toHaveLength(0);
    expect(unidadeTrabalho.veiculos).toHaveLength(0);
    expect(unidadeTrabalho.ordensServico).toHaveLength(0);
  });
});
