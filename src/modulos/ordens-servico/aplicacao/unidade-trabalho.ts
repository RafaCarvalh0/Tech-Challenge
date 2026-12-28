import { RepositorioCliente } from '../../clientes/aplicacao/cliente.repositorio';
import { RepositorioVeiculo } from '../../veiculos/aplicacao/veiculo.repositorio';
import { RepositorioOrdemServico } from './ordem-servico.repositorio';

export const UNIDADE_TRABALHO = Symbol('UNIDADE_TRABALHO');

export interface RepositoriosTransacao {
  clientes: RepositorioCliente;
  veiculos: RepositorioVeiculo;
  ordensServico: RepositorioOrdemServico;
}

/**
 * Executa a operação em uma única transação serializável.
 * Em conflito de concorrência a operação é repetida do início, então ela só
 * pode ter efeitos por meio dos repositórios recebidos.
 */
export interface UnidadeTrabalho {
  executar<T>(
    operacao: (repositorios: RepositoriosTransacao) => Promise<T>,
  ): Promise<T>;
}
