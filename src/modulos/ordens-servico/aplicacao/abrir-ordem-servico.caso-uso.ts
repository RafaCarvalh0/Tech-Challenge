import {
  ErroConflito,
  ErroValidacao,
} from '../../../compartilhado/dominio/erros';
import { RepositorioCliente } from '../../clientes/aplicacao/cliente.repositorio';
import { Cliente } from '../../clientes/dominio/cliente';
import { RepositorioVeiculo } from '../../veiculos/aplicacao/veiculo.repositorio';
import { Placa } from '../../veiculos/dominio/placa';
import { Veiculo } from '../../veiculos/dominio/veiculo';
import { OrdemServico } from '../dominio/ordem-servico';
import { EntradaItensComposicao, montarComposicao } from './montar-composicao';
import { SaidaOrdemServico, paraSaidaOrdemServico } from './ordem-servico.saida';
import { UnidadeTrabalho } from './unidade-trabalho';

interface EntradaVeiculoAbertura {
  placa: string;
  marca?: string;
  modelo?: string;
  ano?: number;
}

export interface EntradaAbrirOrdemServico extends EntradaItensComposicao {
  cliente: { nome: string; cpfCnpj: string; email: string };
  veiculo: EntradaVeiculoAbertura;
  descricao: string;
}

export interface SaidaAberturaOrdemServico extends SaidaOrdemServico {
  codigoAcompanhamento: string;
}

export class CasoUsoAbrirOrdemServico {
  constructor(private readonly unidadeTrabalho: UnidadeTrabalho) {}

  async executar(
    dadosEntrada: EntradaAbrirOrdemServico,
  ): Promise<SaidaAberturaOrdemServico> {
    if (dadosEntrada.servicos.length === 0) {
      throw new ErroValidacao('Informe ao menos um serviço');
    }
    const clienteInformado = Cliente.criar(dadosEntrada.cliente);

    const ordemServico = await this.unidadeTrabalho.executar(
      async (repositorios) => {
        const cliente = await this.obterOuCriarCliente(
          repositorios.clientes,
          clienteInformado,
        );
        const veiculo = await this.obterOuCriarVeiculo(
          repositorios.veiculos,
          cliente.identificador,
          dadosEntrada.veiculo,
        );
        const novaOrdem = OrdemServico.criar({
          clienteId: cliente.identificador,
          veiculoId: veiculo.identificador,
          descricao: dadosEntrada.descricao,
        });
        const composicao = await montarComposicao(
          novaOrdem.identificador,
          dadosEntrada,
          repositorios,
        );
        await repositorios.ordensServico.salvar(novaOrdem);
        await repositorios.composicoes.salvar(composicao);
        return novaOrdem;
      },
    );

    return {
      ...paraSaidaOrdemServico(ordemServico),
      codigoAcompanhamento: ordemServico.codigoAcompanhamento,
    };
  }

  private async obterOuCriarCliente(
    clientes: RepositorioCliente,
    clienteInformado: Cliente,
  ): Promise<Cliente> {
    const clienteExistente = await clientes.buscarPorCpfCnpj(
      clienteInformado.cpfCnpj.valor,
    );
    if (!clienteExistente) {
      await clientes.salvar(clienteInformado);
      return clienteInformado;
    }
    if (!clienteExistente.email) {
      await clientes.atualizar(
        clienteExistente.atualizar({ email: clienteInformado.email?.valor }),
      );
    }
    return clienteExistente;
  }

  private async obterOuCriarVeiculo(
    veiculos: RepositorioVeiculo,
    clienteId: string,
    dadosVeiculo: EntradaVeiculoAbertura,
  ): Promise<Veiculo> {
    const placa = Placa.criar(dadosVeiculo.placa);
    const veiculoExistente = await veiculos.buscarPorPlaca(placa.valor);
    if (veiculoExistente) {
      if (veiculoExistente.clienteId !== clienteId) {
        throw new ErroConflito('Veículo pertence a outro cliente');
      }
      return veiculoExistente;
    }

    const { marca, modelo, ano } = dadosVeiculo;
    if (!marca || !modelo || !ano) {
      throw new ErroValidacao(
        'Marca, modelo e ano são obrigatórios para cadastrar um veículo novo',
      );
    }
    const veiculo = Veiculo.criar({
      clienteId,
      placa: placa.valor,
      marca,
      modelo,
      ano,
    });
    await veiculos.salvar(veiculo);
    return veiculo;
  }
}
