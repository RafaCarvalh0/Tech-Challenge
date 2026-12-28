import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

import { ServicoPrisma } from '../../../banco-dados/prisma.servico';
import {
  ErroConflito,
  ErroValidacao,
} from '../../../compartilhado/dominio/erros';
import { Veiculo } from '../../veiculos/dominio/veiculo';
import { UnidadeTrabalhoPrisma } from './prisma-unidade-trabalho';

function criarErroPrisma(code: string): PrismaClientKnownRequestError {
  return new PrismaClientKnownRequestError('Falha simulada no banco', {
    code,
    clientVersion: '6.19.3',
  });
}

describe('UnidadeTrabalhoPrisma', () => {
  const criarRegistroVeiculo = jest.fn();
  const executarTransacao = jest.fn(
    (operacao: (transacao: unknown) => Promise<unknown>) =>
      operacao({ veiculo: { create: criarRegistroVeiculo } }),
  );
  const unidadeTrabalho = new UnidadeTrabalhoPrisma({
    $transaction: executarTransacao,
  } as unknown as ServicoPrisma);

  it('executa a operação em transação serializável', async () => {
    await expect(
      unidadeTrabalho.executar(async () => 'resultado'),
    ).resolves.toBe('resultado');

    expect(executarTransacao).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
  });

  it('repete a operação quando há conflito de concorrência', async () => {
    const operacao = jest
      .fn()
      .mockRejectedValueOnce(criarErroPrisma('P2034'))
      .mockResolvedValueOnce('resultado');

    await expect(unidadeTrabalho.executar(operacao)).resolves.toBe('resultado');
    expect(operacao).toHaveBeenCalledTimes(2);
  });

  it('repete a operação quando o repositório já traduziu a restrição única', async () => {
    criarRegistroVeiculo
      .mockRejectedValueOnce(criarErroPrisma('P2002'))
      .mockResolvedValueOnce({});
    const veiculo = Veiculo.criar({
      clienteId: 'cliente-1',
      placa: 'ABC1D23',
      marca: 'Honda',
      modelo: 'Civic',
      ano: 2022,
    });

    await unidadeTrabalho.executar(({ veiculos }) => veiculos.salvar(veiculo));

    expect(criarRegistroVeiculo).toHaveBeenCalledTimes(2);
  });

  it('responde com conflito depois de três tentativas', async () => {
    const operacao = jest.fn().mockRejectedValue(criarErroPrisma('P2034'));

    await expect(unidadeTrabalho.executar(operacao)).rejects.toThrow(
      ErroConflito,
    );
    expect(operacao).toHaveBeenCalledTimes(3);
  });

  it('não repete a operação em erro de negócio', async () => {
    const operacao = jest
      .fn()
      .mockRejectedValue(new ErroValidacao('Placa de veículo inválida'));

    await expect(unidadeTrabalho.executar(operacao)).rejects.toThrow(
      ErroValidacao,
    );
    expect(operacao).toHaveBeenCalledTimes(1);
  });
});
