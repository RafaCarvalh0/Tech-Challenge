import {
  ErroConflito,
  ErroNaoEncontrado,
  ErroValidacao,
} from '../../../compartilhado/dominio/erros';
import { CpfCnpj } from '../../clientes/dominio/cpf-cnpj';
import { RepositorioVeiculo } from '../../veiculos/aplicacao/veiculo.repositorio';
import { Placa } from '../../veiculos/dominio/placa';
import { Veiculo } from '../../veiculos/dominio/veiculo';
import { OrdemServico } from '../dominio/ordem-servico';
import { SaidaOrdemServico, paraSaidaOrdemServico } from './ordem-servico.saida';
import { UnidadeTrabalho } from './unidade-trabalho';

interface EntradaVeiculoAbertura {
  placa: string;
  marca?: string;
  modelo?: string;
  ano?: number;
}

export interface EntradaAbrirOrdemServico {
  cpfCnpj: string;
  descricao: string;
  veiculo: EntradaVeiculoAbertura;
}

export interface SaidaAberturaOrdemServico extends SaidaOrdemServico {
  codigoAcompanhamento: string;
}

export class CasoUsoAbrirOrdemServico {
  constructor(private readonly unidadeTrabalho: UnidadeTrabalho) {}

  async executar(
    dadosEntrada: EntradaAbrirOrdemServico,
  ): Promise<SaidaAberturaOrdemServico> {
    const cpfCnpj = CpfCnpj.criar(dadosEntrada.cpfCnpj);

    const ordemServico = await this.unidadeTrabalho.executar(
      async ({ clientes, veiculos, ordensServico }) => {
        const cliente = await clientes.buscarPorCpfCnpj(cpfCnpj.valor);
        if (!cliente) {
          throw new ErroNaoEncontrado('Cliente não encontrado para o CPF/CNPJ');
        }

        const veiculo = await this.obterOuCriarVeiculo(
          veiculos,
          cliente.identificador,
          dadosEntrada.veiculo,
        );
        const novaOrdem = OrdemServico.criar({
          clienteId: cliente.identificador,
          veiculoId: veiculo.identificador,
          descricao: dadosEntrada.descricao,
        });
        await ordensServico.salvar(novaOrdem);
        return novaOrdem;
      },
    );

    return {
      ...paraSaidaOrdemServico(ordemServico),
      codigoAcompanhamento: ordemServico.codigoAcompanhamento,
    };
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
    if (marca === undefined || modelo === undefined || ano === undefined) {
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
