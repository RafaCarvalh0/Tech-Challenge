import { randomInt } from 'node:crypto';

import { Prisma } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

import { ServicoPrisma } from '../../../banco-dados/prisma.servico';
import { ErroConflito } from '../../../compartilhado/dominio/erros';
import { RepositorioPrismaCliente } from '../../clientes/infraestrutura/prisma-cliente.repositorio';
import { RepositorioPrismaPecaInsumo } from '../../pecas-insumos/infraestrutura/prisma-peca-insumo.repositorio';
import { RepositorioPrismaServico } from '../../servicos/infraestrutura/prisma-servico.repositorio';
import { RepositorioPrismaVeiculo } from '../../veiculos/infraestrutura/prisma-veiculo.repositorio';
import {
  RepositoriosTransacao,
  UnidadeTrabalho,
} from '../aplicacao/unidade-trabalho';
import { RepositorioPrismaNovaComposicao } from './prisma-composicao-ordem-servico.repositorio';
import { RepositorioPrismaOrdemServico } from './prisma-ordem-servico.repositorio';

const MAXIMO_TENTATIVAS = 3;
const ESPERA_MAXIMA_EM_MS = 50;
const RESTRICAO_UNICA_VIOLADA = 'P2002';
const CONFLITO_SERIALIZACAO = 'P2034';

export class UnidadeTrabalhoPrisma implements UnidadeTrabalho {
  constructor(private readonly servicoPrisma: ServicoPrisma) {}

  async executar<T>(
    operacao: (repositorios: RepositoriosTransacao) => Promise<T>,
  ): Promise<T> {
    for (let tentativa = 1; ; tentativa += 1) {
      try {
        return await this.servicoPrisma.$transaction(
          (transacao) => operacao(this.criarRepositorios(transacao)),
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error_) {
        if (!this.ehConflitoConcorrencia(error_)) {
          throw error_;
        }
        if (tentativa === MAXIMO_TENTATIVAS) {
          throw new ErroConflito(
            'Não foi possível concluir a operação devido a uma alteração concorrente',
            { cause: error_ },
          );
        }
        await this.esperarAntesDeRepetir(tentativa);
      }
    }
  }

  // Transações que falham juntas e repetem na hora colidem de novo; a espera
  // aleatória separa as tentativas.
  private esperarAntesDeRepetir(tentativa: number): Promise<void> {
    const espera = randomInt(1, ESPERA_MAXIMA_EM_MS * tentativa);
    return new Promise((resolve) => setTimeout(resolve, espera));
  }

  private criarRepositorios(
    transacao: Prisma.TransactionClient,
  ): RepositoriosTransacao {
    return {
      clientes: new RepositorioPrismaCliente(transacao),
      veiculos: new RepositorioPrismaVeiculo(transacao),
      servicos: new RepositorioPrismaServico(transacao),
      pecasInsumos: new RepositorioPrismaPecaInsumo(transacao),
      ordensServico: new RepositorioPrismaOrdemServico(transacao),
      composicoes: new RepositorioPrismaNovaComposicao(transacao),
    };
  }

  // Os repositórios traduzem a restrição única para ErroConflito e mantêm o
  // erro do Prisma em `cause`.
  private ehConflitoConcorrencia(error_: unknown): boolean {
    const erroOriginal = error_ instanceof ErroConflito ? error_.cause : error_;
    return (
      erroOriginal instanceof PrismaClientKnownRequestError &&
      (erroOriginal.code === RESTRICAO_UNICA_VIOLADA ||
        erroOriginal.code === CONFLITO_SERIALIZACAO)
    );
  }
}
