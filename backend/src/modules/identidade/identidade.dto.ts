import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class CadastroCidadaoDto {
  @ApiProperty({ example: 'Maria da Silva Souza' })
  @IsString()
  @MinLength(3)
  nomeCompleto!: string;

  @ApiProperty({ example: '12345678909' })
  @IsString()
  @Matches(/^\d{11}$/, { message: 'CPF deve conter exatamente 11 dígitos numéricos.' })
  cpf!: string;

  @ApiProperty({ example: 'maria@exemplo.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'SenhaForte@2026' })
  @IsString()
  @MinLength(8)
  senha!: string;

  @ApiPropertyOptional({ example: '61999990000' })
  @IsOptional()
  @IsString()
  telefone?: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  consentimentoLgpd!: boolean;
}

export class LoginDto {
  @ApiProperty({ example: 'maria@exemplo.com' })
  @IsString()
  identificador!: string; // e-mail ou CPF

  @ApiProperty({ example: 'SenhaForte@2026' })
  @IsString()
  @MinLength(6)
  senha!: string;

  @ApiPropertyOptional({ example: '123456' })
  @IsOptional()
  @IsString()
  codigoTotp?: string;
}

export class GovBrLoginDto {
  @ApiProperty({ example: '12345678909' })
  @IsString()
  @Matches(/^\d{11}$/)
  cpf!: string;

  @ApiProperty({ example: 'Maria da Silva Souza' })
  @IsString()
  @MinLength(3)
  nomeCompleto!: string;

  @ApiProperty({ example: 'PRATA', enum: ['OURO', 'PRATA', 'BRONZE'] })
  @IsString()
  nivelGovBr!: 'OURO' | 'PRATA' | 'BRONZE';
}

export class ValidarTotpDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/)
  codigo!: string;
}
