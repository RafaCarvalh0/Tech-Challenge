import {
  ErroNaoEncontrado,
  ErroValidacao,
} from '../../../compartilhado/dominio/erros';
import { RepositorioPecaInsumo } from '../../pecas-insumos/aplicacao/peca-insumo.repositorio';
import { RepositorioServico } from '../../servicos/aplicacao/servico.repositorio';
import { StatusOrdemServico } from '../dominio/status-ordem-servico';
import { RepositorioComposicaoOrdemServico } from './composicao-ordem-servico.repositorio';
import {
  SaidaComposicaoOrdemServico,
  paraSaidaComposicaoOrdemServico,
} from './composicao-ordem-servico.saida';
import { EntradaItensComposicao, montarComposicao } from './montar-composicao';
import { RepositorioOrdemServico } from './ordem-servico.repositorio';

export class CasoUsoDefinirComposicaoOrdemServico {
  constructor(
    private readonly ordensServico: RepositorioOrdemServico,
    private readonly composicoes: RepositorioComposicaoOrdemServico,
    private readonly servicos: RepositorioServico,
    private readonly pecasInsumos: RepositorioPecaInsumo,
  ) {}

  async executar(
    ordemServicoId: string,
    dadosEntrada: EntradaItensComposicao,
  ): Promise<SaidaComposicaoOrdemServico> {
    const ordemServico = await this.ordensServico.buscarPorId(ordemServicoId);
    if (!ordemServico) {
      throw new ErroNaoEncontrado('Ordem de serviço não encontrada');
    }
    if (ordemServico.status !== StatusOrdemServico.EM_DIAGNOSTICO) {
      throw new ErroValidacao(
        'A composição só pode ser alterada durante o diagnóstico',
      );
    }

    const composicao = await montarComposicao(ordemServicoId, dadosEntrada, {
      servicos: this.servicos,
      pecasInsumos: this.pecasInsumos,
    });
    await this.composicoes.substituir(composicao);
    return paraSaidaComposicaoOrdemServico(composicao);
  }
}
