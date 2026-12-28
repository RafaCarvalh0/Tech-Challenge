import { ErroNaoEncontrado } from '../../../compartilhado/dominio/erros';
import { RepositorioOrdemServico } from './ordem-servico.repositorio';
import { SaidaOrdemServico } from './ordem-servico.saida';

export type SaidaStatusOrdemServico = Pick<
  SaidaOrdemServico,
  'identificador' | 'status' | 'atualizadoEm'
>;

export class CasoUsoConsultarStatusOrdemServico {
  constructor(private readonly ordensServico: RepositorioOrdemServico) {}

  async executar(identificador: string): Promise<SaidaStatusOrdemServico> {
    const ordemServico = await this.ordensServico.buscarPorId(identificador);
    if (!ordemServico) {
      throw new ErroNaoEncontrado('Ordem de serviço não encontrada');
    }

    return {
      identificador: ordemServico.identificador,
      status: ordemServico.status,
      atualizadoEm: ordemServico.atualizadoEm,
    };
  }
}
