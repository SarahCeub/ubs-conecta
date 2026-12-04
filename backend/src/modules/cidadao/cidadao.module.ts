import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Matches } from 'class-validator';
import { CryptoService } from '../../common/crypto/crypto.service';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditoriaModule, AuditoriaService } from '../auditoria/auditoria.module';

export class AtualizarCidadaoDto {
  @ApiPropertyOptional({ example: '701234567890123' })
  @IsOptional()
  @IsString()
  cns?: string;

  @ApiPropertyOptional({ example: '61999991111' })
  @IsOptional()
  @IsString()
  telefone?: string;

  @ApiPropertyOptional({ example: '1992-05-14' })
  @IsOptional()
  @IsString()
  dataNascimento?: string;

  @ApiPropertyOptional({ example: 'Ana Paula da Silva' })
  @IsOptional()
  @IsString()
  nomeMae?: string;

  @ApiPropertyOptional({ example: '70730510' })
  @IsOptional()
  @IsString()
  cep?: string;

  @ApiPropertyOptional({ example: 'SQN 104 Bloco A' })
  @IsOptional()
  @IsString()
  logradouro?: string;

  @ApiPropertyOptional({ example: '12' })
  @IsOptional()
  @IsString()
  numero?: string;

  @ApiPropertyOptional({ example: 'Apto 204' })
  @IsOptional()
  @IsString()
  complemento?: string;

  @ApiPropertyOptional({ example: 'Asa Norte' })
  @IsOptional()
  @IsString()
  bairro?: string;

  @ApiPropertyOptional({ example: 'Brasília' })
  @IsOptional()
  @IsString()
  cidade?: string;

  @ApiPropertyOptional({ example: 'DF' })
  @IsOptional()
  @IsString()
  uf?: string;

  @ApiPropertyOptional({ example: -15.771 })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: -47.889 })
  @IsOptional()
  @IsNumber()
  longitude?: number;
}

export class CriarDependenteDto {
  @ApiProperty({ example: 'Lucas Souza' })
  @IsString()
  nomeCompleto!: string;

  @ApiPropertyOptional({ example: '98765432100' })
  @IsOptional()
  @Matches(/^\d{11}$/)
  cpf?: string;

  @ApiProperty({ example: '2018-09-20' })
  @IsString()
  dataNascimento!: string;

  @ApiProperty({ example: 'FILHO' })
  @IsString()
  parentesco!: string;
}

@Injectable()
export class CidadaoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async obterMeuPerfil(user: AuthenticatedUser) {
    const cidadao = await this.prisma.cidadao.findUnique({
      where: { usuarioId: user.sub },
      include: {
        usuario: true,
        dependentes: { orderBy: { criadoEm: 'asc' } },
        vinculos: {
          where: { status: 'ATIVO' },
          include: {
            ubs: true,
            microarea: {
              include: { acs: { select: { id: true, nomeCompleto: true } } },
            },
          },
          take: 1,
        },
      },
    });

    if (!cidadao) {
      throw new NotFoundException('Perfil de cidadão não encontrado.');
    }

    const cpf = this.cryptoService.decrypt(cidadao.usuario.cpfEncrypted);
    const cns = cidadao.cnsEncrypted
      ? this.cryptoService.decrypt(cidadao.cnsEncrypted)
      : null;
    const telefone = cidadao.telefoneEncrypted
      ? this.cryptoService.decrypt(cidadao.telefoneEncrypted)
      : null;

    return {
      id: cidadao.id,
      usuarioId: cidadao.usuarioId,
      nomeCompleto: cidadao.usuario.nomeCompleto,
      email: cidadao.usuario.email,
      cpfMascarado: this.cryptoService.maskCpf(cpf),
      cns,
      telefone,
      dataNascimento: cidadao.dataNascimento,
      nomeMae: cidadao.nomeMae,
      cep: cidadao.cep,
      logradouro: cidadao.logradouro,
      numero: cidadao.numero,
      complemento: cidadao.complemento,
      bairro: cidadao.bairro,
      cidade: cidadao.cidade,
      uf: cidadao.uf,
      latitude: cidadao.latitude,
      longitude: cidadao.longitude,
      consentimentoLgpdEm: cidadao.consentimentoLgpdEm,
      vinculoAtivo: cidadao.vinculos[0] ?? null,
      dependentes: cidadao.dependentes.map((d) => ({
        id: d.id,
        nomeCompleto: d.nomeCompleto,
        cpfMascarado: d.cpfEncrypted
          ? this.cryptoService.maskCpf(this.cryptoService.decrypt(d.cpfEncrypted))
          : null,
        dataNascimento: d.dataNascimento,
        parentesco: d.parentesco,
      })),
    };
  }

  async atualizarMeuPerfil(user: AuthenticatedUser, dto: AtualizarCidadaoDto) {
    const cidadao = await this.prisma.cidadao.findUnique({
      where: { usuarioId: user.sub },
    });
    if (!cidadao) {
      throw new NotFoundException('Perfil de cidadão não encontrado.');
    }

    await this.prisma.cidadao.update({
      where: { id: cidadao.id },
      data: {
        cnsEncrypted: dto.cns
          ? this.cryptoService.encrypt(dto.cns)
          : undefined,
        cnsHash: dto.cns ? this.cryptoService.hashLookup(dto.cns) : undefined,
        telefoneEncrypted: dto.telefone
          ? this.cryptoService.encrypt(dto.telefone)
          : undefined,
        dataNascimento: dto.dataNascimento,
        nomeMae: dto.nomeMae,
        cep: dto.cep,
        logradouro: dto.logradouro,
        numero: dto.numero,
        complemento: dto.complemento,
        bairro: dto.bairro,
        cidade: dto.cidade,
        uf: dto.uf,
        latitude: dto.latitude,
        longitude: dto.longitude,
      },
    });

    await this.auditoriaService.registrar({
      atorUsuarioId: user.sub,
      atorPerfil: user.perfil,
      acao: 'ATUALIZAR_CADASTRO_CIDADAO',
      entidade: 'Cidadao',
      entidadeId: cidadao.id,
      cidadaoAlvoId: user.sub,
    });

    return this.obterMeuPerfil(user);
  }

  async adicionarDependente(user: AuthenticatedUser, dto: CriarDependenteDto) {
    const cidadao = await this.prisma.cidadao.findUnique({
      where: { usuarioId: user.sub },
    });
    if (!cidadao) throw new NotFoundException('Cidadão não encontrado.');

    const dependente = await this.prisma.dependente.create({
      data: {
        cidadaoResponsavelId: cidadao.id,
        nomeCompleto: dto.nomeCompleto.trim(),
        cpfEncrypted: dto.cpf ? this.cryptoService.encrypt(dto.cpf) : null,
        cpfHash: dto.cpf ? this.cryptoService.hashLookup(dto.cpf) : null,
        dataNascimento: dto.dataNascimento,
        parentesco: dto.parentesco,
      },
    });

    await this.auditoriaService.registrar({
      atorUsuarioId: user.sub,
      atorPerfil: user.perfil,
      acao: 'ADICIONAR_DEPENDENTE',
      entidade: 'Dependente',
      entidadeId: dependente.id,
      cidadaoAlvoId: user.sub,
    });

    return {
      id: dependente.id,
      nomeCompleto: dependente.nomeCompleto,
      dataNascimento: dependente.dataNascimento,
      parentesco: dependente.parentesco,
    };
  }

  async removerDependente(user: AuthenticatedUser, dependenteId: string) {
    const cidadao = await this.prisma.cidadao.findUnique({
      where: { usuarioId: user.sub },
    });
    if (!cidadao) throw new NotFoundException('Cidadão não encontrado.');

    const dep = await this.prisma.dependente.findFirst({
      where: { id: dependenteId, cidadaoResponsavelId: cidadao.id },
    });
    if (!dep) throw new NotFoundException('Dependente não encontrado.');

    await this.prisma.dependente.delete({ where: { id: dep.id } });
    return { removido: true };
  }

  consultarCadsusSimulado(cpf: string) {
    const clean = cpf.replace(/\D/g, '');
    return {
      fonte: 'CADSUS (Simulação DATASUS)',
      cpfMascarado: this.cryptoService.maskCpf(clean),
      cns: `700${clean.slice(0, 11).padEnd(12, '4')}`,
      situacao: 'ATIVO',
    };
  }
}

@ApiTags('Cadastro do Cidadão')
@ApiBearerAuth()
@Controller('cidadao')
export class CidadaoController {
  constructor(private readonly cidadaoService: CidadaoService) {}

  @Get('me')
  @ApiOperation({ summary: 'Dados completos do cidadão, dependentes e vínculo ativo' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.cidadaoService.obterMeuPerfil(user);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Atualiza dados cadastrais, CNS e endereço do cidadão' })
  atualizar(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AtualizarCidadaoDto,
  ) {
    return this.cidadaoService.atualizarMeuPerfil(user, dto);
  }

  @Post('dependentes')
  @ApiOperation({ summary: 'Adiciona dependente ao núcleo familiar' })
  adicionarDependente(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CriarDependenteDto,
  ) {
    return this.cidadaoService.adicionarDependente(user, dto);
  }

  @Delete('dependentes/:id')
  @ApiOperation({ summary: 'Remove dependente do núcleo familiar' })
  removerDependente(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.cidadaoService.removerDependente(user, id);
  }

  @Get('cadsus/:cpf')
  @ApiOperation({ summary: 'Consulta simulada ao CADSUS para conferência de CNS' })
  cadsus(@Param('cpf') cpf: string) {
    return this.cidadaoService.consultarCadsusSimulado(cpf);
  }
}

@Module({
  imports: [AuditoriaModule],
  controllers: [CidadaoController],
  providers: [CidadaoService],
  exports: [CidadaoService],
})
export class CidadaoModule {}
