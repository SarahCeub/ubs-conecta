import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import {
  AuthenticatedUser,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditoriaModule, AuditoriaService } from '../auditoria/auditoria.module';
import {
  NotificacoesModule,
  NotificacoesService,
} from '../notificacoes/notificacoes.module';
import { TerritorioModule, TerritorioService } from '../territorio/territorio.module';

export class CriarSolicitacaoValidacaoDto {
  @ApiProperty({ example: '70730510' })
  @IsString()
  cepInformado!: string;

  @ApiProperty({ example: 'SQN 104 Bloco A, Apto 204 - Asa Norte' })
  @IsString()
  @MinLength(5)
  enderecoInformado!: string;

  @ApiProperty({ example: -15.771 })
  @IsNumber()
  latitude!: number;

  @ApiProperty({ example: -47.889 })
  @IsNumber()
  longitude!: number;

  @ApiProperty({ example: 'conta_agua_nov2026.pdf' })
  @IsString()
  comprovanteNome!: string;

  @ApiProperty({ example: 'https://storage.local/comprovantes/conta_agua_nov2026.pdf' })
  @IsString()
  comprovanteUrl!: string;

  @ApiPropertyOptional({ example: 'https://storage.local/docs/rg_frente.jpg' })
  @IsOptional()
  @IsString()
  documentoFotoUrl?: string;
}

export class ComplementarSolicitacaoDto {
  @ApiProperty({ example: 'conta_luz_atualizada.pdf' })
  @IsString()
  comprovanteNome!: string;

  @ApiProperty({ example: 'https://storage.local/comprovantes/conta_luz_atualizada.pdf' })
  @IsString()
  comprovanteUrl!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentoFotoUrl?: string;
}

export class DecisaoValidacaoDto {
  @ApiProperty({
    enum: ['APROVAR', 'PEDIR_COMPLEMENTO', 'AGENDAR_VISITA', 'REPROVAR'],
  })
  @IsIn(['APROVAR', 'PEDIR_COMPLEMENTO', 'AGENDAR_VISITA', 'REPROVAR'])
  acao!: 'APROVAR' | 'PEDIR_COMPLEMENTO' | 'AGENDAR_VISITA' | 'REPROVAR';

  @ApiPropertyOptional({ example: 'Comprovante confere com a microárea MA-01.' })
  @IsOptional()
  @IsString()
  justificativa?: string;

  @ApiPropertyOptional({ example: '2026-12-10T09:00:00.000Z' })
  @IsOptional()
  @IsString()
  dataVisita?: string;

  @ApiPropertyOptional({ enum: ['MANHA', 'TARDE'] })
  @IsOptional()
  @IsIn(['MANHA', 'TARDE'])
  turnoVisita?: 'MANHA' | 'TARDE';
}

export class RegistrarResultadoVisitaDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  resultadoConfirmado!: boolean;

  @ApiProperty({ example: 'Moradia confirmada presencialmente; família orientada.' })
  @IsString()
  observacoes!: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  aprovarAutomaticamente?: boolean;
}

@Injectable()
export class ValidacaoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly territorioService: TerritorioService,
    private readonly notificacoesService: NotificacoesService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async criarSolicitacao(
    user: AuthenticatedUser,
    dto: CriarSolicitacaoValidacaoDto,
    tipo: 'VINCULO_INICIAL' | 'TRANSFERENCIA' = 'VINCULO_INICIAL',
  ) {
    const cidadao = await this.prisma.cidadao.findUnique({
      where: { usuarioId: user.sub },
    });
    if (!cidadao) {
      throw new NotFoundException('Cadastro de cidadão não encontrado.');
    }

    // Pré-análise territorial automática (ADR-002 / Seção 5.1)
    const consultaTerritorio =
      await this.territorioService.consultarTerritorioPorCoordenada(
        dto.latitude,
        dto.longitude,
      );

    const cepInfo = this.territorioService.consultarCepSimulado(dto.cepInformado);
    const distanciaGeocodificadaM =
      this.territorioService.distanciaHaversineMetros(
        dto.latitude,
        dto.longitude,
        cepInfo.latitude,
        cepInfo.longitude,
      );

    const ubsDestinoId = consultaTerritorio.coberto
      ? consultaTerritorio.ubs?.id ?? null
      : consultaTerritorio.ubsSugerida?.id ?? null;

    const microareaSugeridaId = consultaTerritorio.coberto
      ? consultaTerritorio.microarea?.id ?? null
      : null;

    const protocolo = `UBS-${new Date().getFullYear()}-${Math.floor(
      100000 + Math.random() * 900000,
    )}`;

    const solicitacao = await this.prisma.$transaction(async (tx) => {
      const created = await tx.solicitacaoValidacao.create({
        data: {
          protocolo,
          tipo,
          cidadaoId: cidadao.id,
          ubsDestinoId,
          microareaSugeridaId,
          status: 'EM_ANALISE',
          cepInformado: dto.cepInformado.replace(/\D/g, ''),
          enderecoInformado: dto.enderecoInformado.trim(),
          latitude: dto.latitude,
          longitude: dto.longitude,
          comprovanteNome: dto.comprovanteNome,
          comprovanteUrl: dto.comprovanteUrl,
          documentoFotoUrl: dto.documentoFotoUrl ?? null,
          distanciaGeocodificadaM,
          dentroDoTerritorio: consultaTerritorio.coberto,
          alertaCoordenacao: !consultaTerritorio.coberto,
        },
        include: {
          ubsDestino: true,
          microareaSugerida: true,
        },
      });

      await tx.notificacaoOutbox.create({
        data: {
          evento: 'validacao.enviada',
          agregadoTipo: 'SolicitacaoValidacao',
          agregadoId: created.id,
          destinatarioUsuarioId: user.sub,
          canal: 'IN_APP',
          titulo: `Solicitação ${protocolo} recebida`,
          mensagem: consultaTerritorio.coberto
            ? `Pré-análise concluída: endereço identificado na ${created.ubsDestino?.nome} (${created.microareaSugerida?.nome}).`
            : 'Seu endereço ficou fora dos polígonos mapeados e foi sinalizado para análise da coordenação.',
          payloadJson: JSON.stringify({
            protocolo,
            dentroDoTerritorio: consultaTerritorio.coberto,
          }),
        },
      });

      return created;
    });

    await this.auditoriaService.registrar({
      atorUsuarioId: user.sub,
      atorPerfil: user.perfil,
      ubsId: ubsDestinoId,
      acao: tipo === 'TRANSFERENCIA' ? 'SOLICITAR_TRANSFERENCIA' : 'SOLICITAR_VINCULO',
      entidade: 'SolicitacaoValidacao',
      entidadeId: solicitacao.id,
      cidadaoAlvoId: user.sub,
      detalhes: {
        protocolo,
        dentroDoTerritorio: solicitacao.dentroDoTerritorio,
        distanciaGeocodificadaM,
      },
    });

    return solicitacao;
  }

  async minhasSolicitacoes(user: AuthenticatedUser) {
    const cidadao = await this.prisma.cidadao.findUnique({
      where: { usuarioId: user.sub },
    });
    if (!cidadao) return [];

    return this.prisma.solicitacaoValidacao.findMany({
      where: { cidadaoId: cidadao.id },
      orderBy: { criadoEm: 'desc' },
      include: {
        ubsDestino: { select: { id: true, nome: true, bairro: true } },
        microareaSugerida: {
          select: { id: true, codigo: true, nome: true },
        },
        visitas: { orderBy: { criadoEm: 'desc' } },
      },
    });
  }

  async filaAnalise(user: AuthenticatedUser) {
    const where: Record<string, unknown> = {};
    if (user.perfil !== 'GESTOR' && user.perfil !== 'ADMIN') {
      where.ubsDestinoId = user.ubsId ?? undefined;
    }
    if (user.perfil === 'ACS' && user.microareaId) {
      where.OR = [
        { microareaSugeridaId: user.microareaId },
        { microareaSugeridaId: null },
      ];
    }

    return this.prisma.solicitacaoValidacao.findMany({
      where,
      orderBy: { criadoEm: 'desc' },
      include: {
        cidadao: {
          include: {
            usuario: {
              select: {
                id: true,
                nomeCompleto: true,
                email: true,
                nivelGovBr: true,
              },
            },
          },
        },
        ubsDestino: { select: { id: true, nome: true } },
        microareaSugerida: {
          select: { id: true, codigo: true, nome: true, acsUsuarioId: true },
        },
        visitas: { orderBy: { criadoEm: 'desc' } },
      },
    });
  }

  async complementar(
    user: AuthenticatedUser,
    solicitacaoId: string,
    dto: ComplementarSolicitacaoDto,
  ) {
    const cidadao = await this.prisma.cidadao.findUnique({
      where: { usuarioId: user.sub },
    });
    const sol = await this.prisma.solicitacaoValidacao.findUnique({
      where: { id: solicitacaoId },
    });
    if (!sol || !cidadao || sol.cidadaoId !== cidadao.id) {
      throw new NotFoundException('Solicitação não encontrada.');
    }
    if (sol.status !== 'PENDENTE_COMPLEMENTO') {
      throw new BadRequestException(
        'Solicitação não está aguardando complemento.',
      );
    }

    return this.prisma.solicitacaoValidacao.update({
      where: { id: sol.id },
      data: {
        comprovanteNome: dto.comprovanteNome,
        comprovanteUrl: dto.comprovanteUrl,
        documentoFotoUrl: dto.documentoFotoUrl ?? sol.documentoFotoUrl,
        status: 'EM_ANALISE',
        motivoPendencia: null,
      },
    });
  }

  async decidir(
    user: AuthenticatedUser,
    solicitacaoId: string,
    dto: DecisaoValidacaoDto,
  ) {
    const sol = await this.prisma.solicitacaoValidacao.findUnique({
      where: { id: solicitacaoId },
      include: {
        cidadao: { include: { usuario: true } },
        microareaSugerida: true,
      },
    });
    if (!sol) throw new NotFoundException('Solicitação não encontrada.');

    if (
      user.perfil !== 'GESTOR' &&
      user.perfil !== 'ADMIN' &&
      user.ubsId &&
      sol.ubsDestinoId &&
      sol.ubsDestinoId !== user.ubsId
    ) {
      throw new ForbiddenException(
        'Você só pode analisar solicitações destinadas à sua UBS.',
      );
    }

    if (dto.acao === 'PEDIR_COMPLEMENTO') {
      if (!dto.justificativa) {
        throw new BadRequestException('Informe o motivo do pedido de complemento.');
      }
      const updated = await this.prisma.solicitacaoValidacao.update({
        where: { id: sol.id },
        data: {
          status: 'PENDENTE_COMPLEMENTO',
          motivoPendencia: dto.justificativa,
          analisadoPorId: user.sub,
        },
      });
      await this.notificacoesService.publicar({
        evento: 'validacao.pendente',
        agregadoTipo: 'SolicitacaoValidacao',
        agregadoId: sol.id,
        destinatarioUsuarioId: sol.cidadao.usuarioId,
        titulo: `Complemento solicitado (${sol.protocolo})`,
        mensagem: dto.justificativa,
      });
      await this.registrarAuditoriaDecisao(user, sol, 'PEDIR_COMPLEMENTO', dto.justificativa);
      return updated;
    }

    if (dto.acao === 'AGENDAR_VISITA') {
      const acsId =
        sol.microareaSugerida?.acsUsuarioId ??
        (user.perfil === 'ACS' ? user.sub : user.sub);
      const dataAgendada = dto.dataVisita
        ? new Date(dto.dataVisita)
        : new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);

      const updated = await this.prisma.$transaction(async (tx) => {
        const s = await tx.solicitacaoValidacao.update({
          where: { id: sol.id },
          data: {
            status: 'VISITA_AGENDADA',
            justificativaParecer:
              dto.justificativa ?? 'Visita domiciliar agendada para o ACS.',
            analisadoPorId: user.sub,
          },
        });
        await tx.visitaDomiciliar.create({
          data: {
            solicitacaoId: sol.id,
            acsId,
            dataAgendada,
            turno: dto.turnoVisita ?? 'MANHA',
            status: 'AGENDADA',
          },
        });
        return s;
      });

      await this.notificacoesService.publicar({
        evento: 'validacao.visita_agendada',
        agregadoTipo: 'SolicitacaoValidacao',
        agregadoId: sol.id,
        destinatarioUsuarioId: sol.cidadao.usuarioId,
        titulo: `Visita domiciliar agendada (${sol.protocolo})`,
        mensagem: `Um Agente Comunitário de Saúde realizará visita em ${dataAgendada.toLocaleDateString('pt-BR')} (${dto.turnoVisita ?? 'MANHA'}).`,
      });
      await this.registrarAuditoriaDecisao(user, sol, 'AGENDAR_VISITA', dto.justificativa);
      return updated;
    }

    if (dto.acao === 'REPROVAR') {
      if (!dto.justificativa) {
        throw new BadRequestException('Justificativa obrigatória para reprovação.');
      }
      const updated = await this.prisma.solicitacaoValidacao.update({
        where: { id: sol.id },
        data: {
          status: 'NAO_APROVADA',
          justificativaParecer: dto.justificativa,
          analisadoPorId: user.sub,
        },
      });
      await this.notificacoesService.publicar({
        evento: 'validacao.reprovada',
        agregadoTipo: 'SolicitacaoValidacao',
        agregadoId: sol.id,
        destinatarioUsuarioId: sol.cidadao.usuarioId,
        titulo: `Solicitação não aprovada (${sol.protocolo})`,
        mensagem: dto.justificativa,
      });
      await this.registrarAuditoriaDecisao(user, sol, 'REPROVAR_VALIDACAO', dto.justificativa);
      return updated;
    }

    // APROVAR
    if (!sol.ubsDestinoId) {
      throw new BadRequestException(
        'Não há UBS de destino definida para aprovar este vínculo.',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // Encerra vínculo ativo anterior se houver
      await tx.vinculo.updateMany({
        where: { cidadaoId: sol.cidadaoId, status: 'ATIVO' },
        data: {
          status: 'ENCERRADO',
          motivoEncerramento:
            sol.tipo === 'TRANSFERENCIA'
              ? 'Transferência aprovada'
              : 'Novo vínculo aprovado',
          fimEm: new Date(),
        },
      });

      await tx.vinculo.create({
        data: {
          cidadaoId: sol.cidadaoId,
          ubsId: sol.ubsDestinoId!,
          microareaId: sol.microareaSugeridaId,
          status: 'ATIVO',
        },
      });

      // Atualiza endereço cadastrado do cidadão
      await tx.cidadao.update({
        where: { id: sol.cidadaoId },
        data: {
          cep: sol.cepInformado,
          logradouro: sol.enderecoInformado,
          latitude: sol.latitude,
          longitude: sol.longitude,
        },
      });

      const approved = await tx.solicitacaoValidacao.update({
        where: { id: sol.id },
        data: {
          status: 'APROVADA',
          justificativaParecer:
            dto.justificativa ?? 'Vínculo aprovado pela equipe da UBS.',
          analisadoPorId: user.sub,
        },
      });

      await tx.notificacaoOutbox.create({
        data: {
          evento: 'validacao.aprovada',
          agregadoTipo: 'SolicitacaoValidacao',
          agregadoId: sol.id,
          destinatarioUsuarioId: sol.cidadao.usuarioId,
          canal: 'IN_APP',
          titulo: `Vínculo aprovado! (${sol.protocolo})`,
          mensagem:
            'Seu vínculo à UBS foi ativado. Você já pode agendar consultas online.',
          payloadJson: JSON.stringify({ ubsId: sol.ubsDestinoId }),
        },
      });

      return approved;
    });

    await this.registrarAuditoriaDecisao(user, sol, 'APROVAR_VINCULO', dto.justificativa);
    return updated;
  }

  async registrarResultadoVisita(
    user: AuthenticatedUser,
    visitaId: string,
    dto: RegistrarResultadoVisitaDto,
  ) {
    const visita = await this.prisma.visitaDomiciliar.findUnique({
      where: { id: visitaId },
      include: { solicitacao: true },
    });
    if (!visita) throw new NotFoundException('Visita não encontrada.');

    await this.prisma.visitaDomiciliar.update({
      where: { id: visitaId },
      data: {
        status: 'REALIZADA',
        resultadoConfirmado: dto.resultadoConfirmado,
        observacoes: dto.observacoes,
        realizadaEm: new Date(),
      },
    });

    if (dto.resultadoConfirmado && dto.aprovarAutomaticamente) {
      return this.decidir(user, visita.solicitacaoId, {
        acao: 'APROVAR',
        justificativa: `Visita domiciliar confirmada: ${dto.observacoes}`,
      });
    }

    return this.prisma.solicitacaoValidacao.update({
      where: { id: visita.solicitacaoId },
      data: {
        status: 'EM_ANALISE',
        justificativaParecer: `Resultado de visita registrado: ${dto.observacoes}`,
      },
    });
  }

  private async registrarAuditoriaDecisao(
    user: AuthenticatedUser,
    sol: { id: string; ubsDestinoId: string | null; cidadao: { usuarioId: string } },
    acao: string,
    justificativa?: string,
  ) {
    await this.auditoriaService.registrar({
      atorUsuarioId: user.sub,
      atorPerfil: user.perfil,
      ubsId: sol.ubsDestinoId,
      acao,
      entidade: 'SolicitacaoValidacao',
      entidadeId: sol.id,
      cidadaoAlvoId: sol.cidadao.usuarioId,
      detalhes: { justificativa },
    });
  }
}

@ApiTags('Validação de Vínculo')
@ApiBearerAuth()
@Controller('validacoes')
@UseGuards(RolesGuard)
export class ValidacaoController {
  constructor(private readonly validacaoService: ValidacaoService) {}

  @Post()
  @ApiOperation({ summary: 'Envia solicitação de vínculo com endereço, mapa e comprovante' })
  criar(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CriarSolicitacaoValidacaoDto,
  ) {
    return this.validacaoService.criarSolicitacao(user, dto, 'VINCULO_INICIAL');
  }

  @Get('minhas')
  @ApiOperation({ summary: 'Acompanhamento das solicitações do cidadão' })
  minhas(@CurrentUser() user: AuthenticatedUser) {
    return this.validacaoService.minhasSolicitacoes(user);
  }

  @Roles('ACS', 'RECEPCAO', 'PROFISSIONAL', 'COORDENACAO', 'GESTOR', 'ADMIN')
  @Get('fila')
  @ApiOperation({ summary: 'Fila de análise territorial da equipe da UBS' })
  fila(@CurrentUser() user: AuthenticatedUser) {
    return this.validacaoService.filaAnalise(user);
  }

  @Patch(':id/complementar')
  @ApiOperation({ summary: 'Cidadão envia documento complementar' })
  complementar(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ComplementarSolicitacaoDto,
  ) {
    return this.validacaoService.complementar(user, id, dto);
  }

  @Roles('ACS', 'RECEPCAO', 'PROFISSIONAL', 'COORDENACAO', 'GESTOR', 'ADMIN')
  @Patch(':id/decisao')
  @ApiOperation({
    summary: 'Equipe decide: aprovar, pedir complemento, agendar visita ou reprovar',
  })
  decidir(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: DecisaoValidacaoDto,
  ) {
    return this.validacaoService.decidir(user, id, dto);
  }

  @Roles('ACS', 'COORDENACAO', 'GESTOR', 'ADMIN')
  @Patch('visitas/:visitaId/registrar')
  @ApiOperation({ summary: 'ACS registra resultado de visita domiciliar' })
  registrarVisita(
    @CurrentUser() user: AuthenticatedUser,
    @Param('visitaId') visitaId: string,
    @Body() dto: RegistrarResultadoVisitaDto,
  ) {
    return this.validacaoService.registrarResultadoVisita(user, visitaId, dto);
  }
}

@Module({
  imports: [TerritorioModule, NotificacoesModule, AuditoriaModule],
  controllers: [ValidacaoController],
  providers: [ValidacaoService],
  exports: [ValidacaoService],
})
export class ValidacaoModule {}
