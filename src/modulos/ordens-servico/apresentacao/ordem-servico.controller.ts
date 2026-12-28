import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
  Query,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CasoUsoCriarOrdemServico } from '../aplicacao/criar-ordem-servico.caso-uso';
import { CasoUsoAbrirOrdemServico } from '../aplicacao/abrir-ordem-servico.caso-uso';
import { CasoUsoConsultarStatusOrdemServico } from '../aplicacao/consultar-status-ordem-servico.caso-uso';
import { CasoUsoExecutarAcaoOrdemServico } from '../aplicacao/executar-acao-ordem-servico.caso-uso';
import { CasoUsoListarOrdensServico } from '../aplicacao/listar-ordens-servico.caso-uso';
import { CasoUsoObterOrdemServico } from '../aplicacao/obter-ordem-servico.caso-uso';
import { CasoUsoDefinirComposicaoOrdemServico } from '../aplicacao/definir-composicao-ordem-servico.caso-uso';
import { CasoUsoGerarOrcamento } from '../aplicacao/gerar-orcamento.caso-uso';
import { CasoUsoDecidirOrcamento } from '../aplicacao/decidir-orcamento.caso-uso';
import { AcaoOrdemServico } from '../dominio/acao-ordem-servico';
import {
  DadosAbrirOrdemServico,
  DadosCriarOrdemServico,
  DadosListarOrdensServico,
  DadosDefinirComposicaoOrdemServico,
  DadosDecidirOrcamento,
} from './ordem-servico.dto';

@ApiTags('ordens-servico')
@ApiBearerAuth()
@Controller('ordens-servico')
export class ControladorOrdemServico {
  constructor(
    private readonly criarOrdemServico: CasoUsoCriarOrdemServico,
    private readonly abrirOrdemServico: CasoUsoAbrirOrdemServico,
    private readonly obterOrdemServico: CasoUsoObterOrdemServico,
    private readonly consultarStatusOrdemServico: CasoUsoConsultarStatusOrdemServico,
    private readonly listarOrdensServico: CasoUsoListarOrdensServico,
    private readonly executarAcaoOrdemServico: CasoUsoExecutarAcaoOrdemServico,
    private readonly definirComposicaoOrdemServico: CasoUsoDefinirComposicaoOrdemServico,
    private readonly gerarOrcamento: CasoUsoGerarOrcamento,
    private readonly decidirOrcamento: CasoUsoDecidirOrcamento,
  ) {}

  @Post()
  @ApiCreatedResponse({ description: 'Ordem de serviço criada' })
  @ApiNotFoundResponse({ description: 'Cliente ou veículo não encontrado' })
  criar(@Body() dadosEntrada: DadosCriarOrdemServico) {
    return this.criarOrdemServico.executar(dadosEntrada);
  }

  @Post('abertura')
  @ApiCreatedResponse({
    description:
      'Ordem de serviço aberta; cliente, veículo, serviços e peças são gravados juntos',
  })
  @ApiBadRequestResponse({
    description: 'Dados inválidos ou estoque insuficiente',
  })
  @ApiNotFoundResponse({
    description: 'Serviço, peça ou insumo não encontrado',
  })
  @ApiConflictResponse({
    description: 'Veículo pertence a outro cliente ou alteração concorrente',
  })
  criarPeloFluxoDeAbertura(@Body() dadosEntrada: DadosAbrirOrdemServico) {
    return this.abrirOrdemServico.executar(dadosEntrada);
  }

  @Get()
  @ApiOkResponse({ description: 'Ordens de serviço listadas' })
  listar(@Query() filtros: DadosListarOrdensServico) {
    return this.listarOrdensServico.executar(filtros);
  }

  @Get(':identificador')
  @ApiOkResponse({ description: 'Ordem de serviço encontrada' })
  @ApiNotFoundResponse({ description: 'Ordem de serviço não encontrada' })
  buscarPorId(@Param('identificador') identificador: string) {
    return this.obterOrdemServico.executar(identificador);
  }

  @Get(':identificador/status')
  @ApiOkResponse({
    description: 'Identificador, status atual e data da última atualização',
  })
  @ApiUnauthorizedResponse({ description: 'Token ausente ou inválido' })
  @ApiNotFoundResponse({ description: 'Ordem de serviço não encontrada' })
  buscarStatus(@Param('identificador') identificador: string) {
    return this.consultarStatusOrdemServico.executar(identificador);
  }

  @Put(':identificador/composicao')
  @ApiOkResponse({ description: 'Composição da ordem de serviço definida' })
  @ApiNotFoundResponse({
    description: 'Ordem de serviço, serviço ou peça não encontrada',
  })
  definirComposicao(
    @Param('identificador') identificador: string,
    @Body() dadosEntrada: DadosDefinirComposicaoOrdemServico,
  ) {
    return this.definirComposicaoOrdemServico.executar(
      identificador,
      dadosEntrada,
    );
  }

  @Post(':identificador/orcamento')
  @ApiCreatedResponse({ description: 'Orçamento gerado e enviado' })
  @ApiNotFoundResponse({ description: 'Ordem de serviço não encontrada' })
  gerar(@Param('identificador') identificador: string) {
    return this.gerarOrcamento.executar(identificador);
  }

  @Patch(':identificador/orcamento/decisao')
  @ApiOkResponse({ description: 'Decisão do orçamento registrada' })
  @ApiNotFoundResponse({ description: 'Orçamento não encontrado' })
  decidir(
    @Param('identificador') identificador: string,
    @Body() dadosEntrada: DadosDecidirOrcamento,
  ) {
    return this.decidirOrcamento.executar(
      identificador,
      dadosEntrada.decisao,
    );
  }

  @Patch(':identificador/acoes/:acao')
  @ApiOkResponse({ description: 'Ação executada e status atualizado' })
  @ApiNotFoundResponse({ description: 'Ordem de serviço não encontrada' })
  @ApiParam({ name: 'acao', enum: AcaoOrdemServico })
  executarAcao(
    @Param('identificador') identificador: string,
    @Param('acao', new ParseEnumPipe(AcaoOrdemServico))
    acao: AcaoOrdemServico,
  ) {
    return this.executarAcaoOrdemServico.executar(identificador, acao);
  }
}
