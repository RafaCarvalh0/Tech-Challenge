import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength } from 'class-validator';

export class DadosCriarCliente {
  @ApiProperty({ example: 'Maria da Silva' })
  @IsString()
  @MinLength(2)
  nome!: string;

  @ApiProperty({ example: '529.982.247-25' })
  @IsString()
  cpfCnpj!: string;

  @ApiProperty({
    type: String,
    format: 'email',
    example: 'maria@example.com',
    required: false,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  email?: string | null;
}

export class DadosAtualizarCliente {
  @ApiProperty({ example: 'Maria da Silva', required: false })
  @IsOptional()
  @IsString()
  @MinLength(2)
  nome?: string;

  @ApiProperty({ example: '529.982.247-25', required: false })
  @IsOptional()
  @IsString()
  cpfCnpj?: string;

  @ApiProperty({
    type: String,
    format: 'email',
    description: 'Envie null para remover o e-mail',
    example: 'maria@example.com',
    required: false,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  email?: string | null;
}
