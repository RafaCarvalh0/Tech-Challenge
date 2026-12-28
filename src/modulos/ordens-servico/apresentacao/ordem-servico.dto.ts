import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  ValidateNested,
  IsArray,
  ArrayUnique,
} from 'class-validator';

import { StatusOrdemServico } from '../dominio/status-ordem-servico';
import { DecisaoOrcamento } from '../dominio/decisao-orcamento';

// Maior valor aceito pela coluna INTEGER do banco.
const QUANTIDADE_MAXIMA = 2147483647;

export class DadosCriarOrdemServico {
  @ApiProperty()
  @IsString()
  clienteId!: string;

  @ApiProperty()
  @IsString()
  veiculoId!: string;

  @ApiProperty({ example: 'Troca de óleo e diagnóstico dos freios' })
  @IsString()
  @MinLength(3)
  descricao!: string;
}

export class DadosListarOrdensServico {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  clienteId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  veiculoId?: string;

  @ApiProperty({ enum: StatusOrdemServico, required: false })
  @IsOptional()
  @IsEnum(StatusOrdemServico)
  status?: StatusOrdemServico;
}

export class DadosVeiculoAberturaOrdemServico {
  @ApiProperty({ example: 'ABC1D23' })
  @IsString()
  placa!: string;

  @ApiProperty({ example: 'Honda', required: false })
  @IsOptional()
  @IsString()
  @MinLength(2)
  marca?: string;

  @ApiProperty({ example: 'Civic', required: false })
  @IsOptional()
  @IsString()
  @MinLength(1)
  modelo?: string;

  @ApiProperty({ example: 2022, required: false })
  @IsOptional()
  @IsInt()
  @Min(1886)
  @Max(new Date().getFullYear() + 1)
  ano?: number;
}

export class DadosClienteAberturaOrdemServico {
  @ApiProperty({ example: 'Ana Souza' })
  @IsString()
  @MinLength(2)
  nome!: string;

  @ApiProperty({ example: '529.982.247-25' })
  @IsString()
  cpfCnpj!: string;

  @ApiProperty({ format: 'email', example: 'ana@example.com' })
  @IsString()
  email!: string;
}

export class DadosItemServicoComposicao {
  @ApiProperty()
  @IsString()
  servicoId!: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(QUANTIDADE_MAXIMA)
  quantidade!: number;
}

export class DadosItemPecaInsumoComposicao {
  @ApiProperty()
  @IsString()
  pecaInsumoId!: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(QUANTIDADE_MAXIMA)
  quantidade!: number;
}

export class DadosAbrirOrdemServico {
  @ApiProperty({
    type: DadosClienteAberturaOrdemServico,
    description:
      'Cliente já cadastrado é identificado pelo CPF/CNPJ e mantém nome e e-mail; se não tiver e-mail, recebe o informado',
  })
  @IsObject()
  @ValidateNested()
  @Type(() => DadosClienteAberturaOrdemServico)
  cliente!: DadosClienteAberturaOrdemServico;

  @ApiProperty({
    type: DadosVeiculoAberturaOrdemServico,
    description:
      'Veículo já cadastrado pode vir só com a placa; o novo exige marca, modelo e ano',
  })
  @IsObject()
  @ValidateNested()
  @Type(() => DadosVeiculoAberturaOrdemServico)
  veiculo!: DadosVeiculoAberturaOrdemServico;

  @ApiProperty({ example: 'Troca de óleo e diagnóstico dos freios' })
  @IsString()
  @MinLength(3)
  descricao!: string;

  @ApiProperty({ type: [DadosItemServicoComposicao], minItems: 1 })
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => DadosItemServicoComposicao)
  servicos!: DadosItemServicoComposicao[];

  @ApiProperty({ type: [DadosItemPecaInsumoComposicao] })
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => DadosItemPecaInsumoComposicao)
  pecasInsumos!: DadosItemPecaInsumoComposicao[];
}

export class DadosDefinirComposicaoOrdemServico {
  @ApiProperty({ type: [DadosItemServicoComposicao] })
  @IsArray()
  @IsObject({ each: true })
  @ArrayUnique((item: DadosItemServicoComposicao) => item.servicoId)
  @ValidateNested({ each: true })
  @Type(() => DadosItemServicoComposicao)
  servicos!: DadosItemServicoComposicao[];

  @ApiProperty({ type: [DadosItemPecaInsumoComposicao] })
  @IsArray()
  @IsObject({ each: true })
  @ArrayUnique((item: DadosItemPecaInsumoComposicao) => item.pecaInsumoId)
  @ValidateNested({ each: true })
  @Type(() => DadosItemPecaInsumoComposicao)
  pecasInsumos!: DadosItemPecaInsumoComposicao[];
}

export class DadosDecidirOrcamento {
  @ApiProperty({ enum: DecisaoOrcamento, example: DecisaoOrcamento.APROVAR })
  @IsEnum(DecisaoOrcamento)
  decisao!: DecisaoOrcamento;
}
