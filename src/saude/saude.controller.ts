import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';

import { RotaPublica } from '../modulos/autenticacao/apresentacao/rota-publica.decorador';
import { VerificadorBancoDados } from './verificador-banco-dados';

export const TEMPO_LIMITE_PRONTIDAO_MS = 2000;

@ApiTags('saude')
@Controller('saude')
export class ControladorSaude {
  private readonly registrador = new Logger(ControladorSaude.name);

  constructor(private readonly verificadorBancoDados: VerificadorBancoDados) {}

  @Get()
  @RotaPublica()
  @ApiOkResponse({ schema: { example: { situacao: 'ok' } } })
  obterSaude(): { situacao: 'ok' } {
    return { situacao: 'ok' };
  }

  @Get('prontidao')
  @RotaPublica()
  @ApiOkResponse({ schema: { example: { situacao: 'pronto' } } })
  @ApiServiceUnavailableResponse({
    schema: { example: { situacao: 'indisponivel' } },
  })
  async obterProntidao(): Promise<{ situacao: 'pronto' }> {
    let temporizador: NodeJS.Timeout | undefined;
    const tempoEsgotado = new Promise<never>((_, rejeitar) => {
      temporizador = setTimeout(
        () => rejeitar(new Error('tempo limite da verificação do banco esgotado')),
        TEMPO_LIMITE_PRONTIDAO_MS,
      );
    });

    try {
      await Promise.race([
        this.verificadorBancoDados.verificarConexao(),
        tempoEsgotado,
      ]);
      return { situacao: 'pronto' };
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      this.registrador.warn(`Banco de dados indisponível: ${mensagem}`);
      throw new ServiceUnavailableException({ situacao: 'indisponivel' });
    } finally {
      clearTimeout(temporizador);
    }
  }
}
