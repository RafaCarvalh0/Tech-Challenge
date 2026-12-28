import { ComposicaoOrdemServico } from '../dominio/composicao-ordem-servico';

export const REPOSITORIO_COMPOSICAO_ORDEM_SERVICO = Symbol(
  'REPOSITORIO_COMPOSICAO_ORDEM_SERVICO',
);

export interface RepositorioComposicaoOrdemServico {
  buscarPorOrdemServicoId(
    ordemServicoId: string,
  ): Promise<ComposicaoOrdemServico | null>;
  substituir(composicao: ComposicaoOrdemServico): Promise<void>;
}

/** Grava a composição de uma OS criada na mesma transação. */
export interface RepositorioNovaComposicao {
  salvar(composicao: ComposicaoOrdemServico): Promise<void>;
}
