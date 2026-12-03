import { ServiceUnavailableException } from '@nestjs/common';

import {
  ControladorSaude,
  TEMPO_LIMITE_PRONTIDAO_MS,
} from './saude.controller';
import { VerificadorBancoDados } from './verificador-banco-dados';

function criarVerificador(
  verificarConexao: () => Promise<void>,
): VerificadorBancoDados {
  return { verificarConexao };
}

describe('ControladorSaude', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('informa que o processo está vivo sem consultar o banco', () => {
    const verificarConexao = jest.fn(() => Promise.resolve());
    const controlador = new ControladorSaude(
      criarVerificador(verificarConexao),
    );

    expect(controlador.obterSaude()).toEqual({ situacao: 'quebrado' });
    expect(verificarConexao).not.toHaveBeenCalled();
  });

  it('informa que está pronto quando o banco responde', async () => {
    const controlador = new ControladorSaude(
      criarVerificador(() => Promise.resolve()),
    );

    await expect(controlador.obterProntidao()).resolves.toEqual({
      situacao: 'pronto',
    });
  });

  it('responde indisponível quando o banco falha', async () => {
    const controlador = new ControladorSaude(
      criarVerificador(() => Promise.reject(new Error('conexão recusada'))),
    );

    const erro = await controlador.obterProntidao().catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ServiceUnavailableException);
    expect((erro as ServiceUnavailableException).getResponse()).toEqual({
      situacao: 'indisponivel',
    });
  });

  it('responde indisponível quando o banco não responde dentro do tempo limite', async () => {
    jest.useFakeTimers();
    const controlador = new ControladorSaude(
      criarVerificador(() => new Promise<void>(() => undefined)),
    );

    const resultado = controlador.obterProntidao().catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(TEMPO_LIMITE_PRONTIDAO_MS);
    const erro = await resultado;

    expect(erro).toBeInstanceOf(ServiceUnavailableException);
    expect((erro as ServiceUnavailableException).getResponse()).toEqual({
      situacao: 'indisponivel',
    });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('não deixa temporizador pendente quando o banco responde a tempo', async () => {
    jest.useFakeTimers();
    const controlador = new ControladorSaude(
      criarVerificador(() => Promise.resolve()),
    );

    await controlador.obterProntidao();

    expect(jest.getTimerCount()).toBe(0);
  });
});
