import {
  ErroConflito,
  ErroNaoEncontrado,
  ErroValidacao,
} from "../../../compartilhado/dominio/erros";
import { RepositorioCliente } from "../../clientes/aplicacao/cliente.repositorio";
import { Cliente } from "../../clientes/dominio/cliente";
import { RepositorioVeiculo } from "../../veiculos/aplicacao/veiculo.repositorio";
import { Veiculo } from "../../veiculos/dominio/veiculo";
import { OrdemServico } from "../dominio/ordem-servico";
import { CasoUsoAbrirOrdemServico } from "./abrir-ordem-servico.caso-uso";
import { RepositorioOrdemServico } from "./ordem-servico.repositorio";
import { RepositoriosTransacao, UnidadeTrabalho } from "./unidade-trabalho";

class UnidadeTrabalhoEmMemoria implements UnidadeTrabalho {
  readonly ordensServico: OrdemServico[] = [];

  constructor(
    private readonly clientes: Cliente[],
    readonly veiculos: Veiculo[] = [],
    private readonly falharAoSalvarOrdem = false,
  ) {}

  async executar<T>(
    operacao: (repositorios: RepositoriosTransacao) => Promise<T>,
  ): Promise<T> {
    const veiculosNovos: Veiculo[] = [];
    const ordensNovas: OrdemServico[] = [];
    const resultado = await operacao({
      clientes: {
        buscarPorCpfCnpj: async (cpfCnpj) =>
          this.clientes.find((item) => item.cpfCnpj.valor === cpfCnpj) ?? null,
      } as RepositorioCliente,
      veiculos: {
        buscarPorPlaca: async (placa) =>
          this.veiculos.find((item) => item.placa.valor === placa) ?? null,
        salvar: async (veiculo) => {
          veiculosNovos.push(veiculo);
        },
      } as RepositorioVeiculo,
      ordensServico: {
        salvar: async (ordemServico) => {
          if (this.falharAoSalvarOrdem) {
            throw new Error("Falha simulada no banco");
          }
          ordensNovas.push(ordemServico);
        },
      } as RepositorioOrdemServico,
    });

    this.veiculos.push(...veiculosNovos);
    this.ordensServico.push(...ordensNovas);
    return resultado;
  }
}

function criarCliente(): Cliente {
  return Cliente.restaurar({
    identificador: "cliente-1",
    nome: "Maria da Silva",
    cpfCnpj: "52998224725",
    email: null,
    criadoEm: new Date("2026-10-27T12:00:00.000Z"),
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
    criadoEm: new Date("2026-10-27T12:00:00.000Z"),
  });
}

describe("Abertura da ordem de serviço", () => {
  const entradaBase = {
    cpfCnpj: "529.982.247-25",
    descricao: "Troca de óleo",
    veiculo: { placa: "abc1d23" },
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

  it("abre a OS usando CPF/CNPJ e veículo já cadastrado", async () => {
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
    expect(unidadeTrabalho.veiculos).toHaveLength(1);
  });

  it("cadastra o veículo novo durante a abertura", async () => {
    const unidadeTrabalho = new UnidadeTrabalhoEmMemoria([criarCliente()]);
    const casoUso = new CasoUsoAbrirOrdemServico(unidadeTrabalho);
    const resultado = await casoUso.executar(entradaVeiculoNovo);
    expect(unidadeTrabalho.veiculos).toHaveLength(1);
    expect(resultado.veiculoId).toBe(unidadeTrabalho.veiculos[0].identificador);
  });

  it("rejeita cliente não cadastrado", async () => {
    const casoUso = new CasoUsoAbrirOrdemServico(
      new UnidadeTrabalhoEmMemoria([]),
    );
    await expect(casoUso.executar(entradaBase)).rejects.toThrow(
      ErroNaoEncontrado,
    );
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

  it("não persiste veículo quando a criação da OS falha", async () => {
    const unidadeTrabalho = new UnidadeTrabalhoEmMemoria(
      [criarCliente()],
      [],
      true,
    );
    const casoUso = new CasoUsoAbrirOrdemServico(unidadeTrabalho);
    await expect(casoUso.executar(entradaVeiculoNovo)).rejects.toThrow(
      "Falha simulada no banco",
    );
    expect(unidadeTrabalho.veiculos).toHaveLength(0);
  });
});
