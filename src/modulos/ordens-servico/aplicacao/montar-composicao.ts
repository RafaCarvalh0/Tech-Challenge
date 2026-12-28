import {
  ErroNaoEncontrado,
  ErroValidacao,
} from '../../../compartilhado/dominio/erros';
import { RepositorioPecaInsumo } from '../../pecas-insumos/aplicacao/peca-insumo.repositorio';
import { RepositorioServico } from '../../servicos/aplicacao/servico.repositorio';
import { ComposicaoOrdemServico } from '../dominio/composicao-ordem-servico';

export interface EntradaItensComposicao {
  servicos: Array<{ servicoId: string; quantidade: number }>;
  pecasInsumos: Array<{ pecaInsumoId: string; quantidade: number }>;
}

interface RepositoriosCatalogo {
  servicos: RepositorioServico;
  pecasInsumos: RepositorioPecaInsumo;
}

/** Busca os itens no catálogo, confere o estoque e monta a composição da OS. */
export async function montarComposicao(
  ordemServicoId: string,
  itens: EntradaItensComposicao,
  catalogo: RepositoriosCatalogo,
): Promise<ComposicaoOrdemServico> {
  const servicos = await Promise.all(
    itens.servicos.map(async (item) => {
      const servico = await catalogo.servicos.buscarPorId(item.servicoId);
      if (!servico) {
        throw new ErroNaoEncontrado('Serviço não encontrado');
      }
      return { servico, quantidade: item.quantidade };
    }),
  );
  const pecasInsumos = await Promise.all(
    itens.pecasInsumos.map(async (item) => {
      const pecaInsumo = await catalogo.pecasInsumos.buscarPorId(
        item.pecaInsumoId,
      );
      if (!pecaInsumo) {
        throw new ErroNaoEncontrado('Peça ou insumo não encontrado');
      }
      if (pecaInsumo.quantidadeEstoque < item.quantidade) {
        throw new ErroValidacao(
          `Estoque insuficiente para ${pecaInsumo.codigo}`,
        );
      }
      return { pecaInsumo, quantidade: item.quantidade };
    }),
  );

  return ComposicaoOrdemServico.criar({
    ordemServicoId,
    servicos,
    pecasInsumos,
  });
}
