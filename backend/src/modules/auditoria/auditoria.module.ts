import {
  Controller,
  Get,
  Injectable,
  Module,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../prisma/prisma.service';

export interface RegistrarAuditoriaInput {
  atorUsuarioId?: string | null;
  atorPerfil: string;
  ubsId?: string | null;
  acao: string;
  entidade: string;
  entidadeId: string;
  cidadaoAlvoId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  detalhes?: Record<string, unknown>;
}

@Injectable()
export class AuditoriaService {
  constructor(private readonly prisma: PrismaService) {}

  async registrar(input: RegistrarAuditoriaInput) {
    return this.prisma.auditoriaLog.create({
      data: {
        atorUsuarioId: input.atorUsuarioId ?? null,
        atorPerfil: input.atorPerfil,
        ubsId: input.ubsId ?? null,
        acao: input.acao,
        entidade: input.entidade,
        entidadeId: input.entidadeId,
        cidadaoAlvoId: input.cidadaoAlvoId ?? null,
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
        detalhesJson: input.detalhes ? JSON.stringify(input.detalhes) : null,
      },
    });
  }

  async listarLogs(user: AuthenticatedUser, limit = 50) {
    const where =
      user.perfil === 'CIDADAO'
        ? { cidadaoAlvoId: user.sub }
        : user.perfil === 'GESTOR' || user.perfil === 'ADMIN'
          ? {}
          : { ubsId: user.ubsId ?? undefined };

    return this.prisma.auditoriaLog.findMany({
      where,
      orderBy: { criadoEm: 'desc' },
      take: Math.min(limit, 200),
      include: {
        ator: {
          select: { id: true, nomeCompleto: true, perfil: true },
        },
      },
    });
  }

  async obterIndicadores(user: AuthenticatedUser) {
    const ubsFilter =
      user.perfil === 'GESTOR' || user.perfil === 'ADMIN'
        ? {}
        : { ubsDestinoId: user.ubsId ?? undefined };

    const ubsAgendamentoFilter =
      user.perfil === 'GESTOR' || user.perfil === 'ADMIN'
        ? {}
        : { ubsId: user.ubsId ?? undefined };

    const [
      totalValidacoes,
      pendentesValidacao,
      aprovadas,
      visitasAgendadas,
      totalAgendamentos,
      faltas,
      vinculosAtivos,
    ] = await Promise.all([
      this.prisma.solicitacaoValidacao.count({ where: ubsFilter }),
      this.prisma.solicitacaoValidacao.count({
        where: {
          ...ubsFilter,
          status: { in: ['ENVIADA', 'PRE_ANALISE', 'EM_ANALISE'] },
        },
      }),
      this.prisma.solicitacaoValidacao.count({
        where: { ...ubsFilter, status: 'APROVADA' },
      }),
      this.prisma.solicitacaoValidacao.count({
        where: { ...ubsFilter, status: 'VISITA_AGENDADA' },
      }),
      this.prisma.agendamento.count({ where: ubsAgendamentoFilter }),
      this.prisma.agendamento.count({
        where: { ...ubsAgendamentoFilter, status: 'FALTA' },
      }),
      this.prisma.vinculo.count({
        where: { ...ubsAgendamentoFilter, status: 'ATIVO' },
      }),
    ]);

    const taxaFaltasPercent =
      totalAgendamentos > 0
        ? Number(((faltas / totalAgendamentos) * 100).toFixed(1))
        : 0;

    return {
      totalValidacoes,
      pendentesValidacao,
      aprovadas,
      visitasAgendadas,
      totalAgendamentos,
      faltas,
      taxaFaltasPercent,
      vinculosAtivos,
    };
  }
}

@ApiTags('Auditoria e Relatórios')
@ApiBearerAuth()
@Controller('auditoria')
@UseGuards(RolesGuard)
export class AuditoriaController {
  constructor(private readonly auditoriaService: AuditoriaService) {}

  @Get('logs')
  @ApiOperation({
    summary: 'Lista trilha de auditoria LGPD conforme escopo do usuário',
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  listarLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limit?: string,
  ) {
    return this.auditoriaService.listarLogs(
      user,
      limit ? Number(limit) || 50 : 50,
    );
  }

  @Get('indicadores')
  @Roles('ACS', 'RECEPCAO', 'PROFISSIONAL', 'COORDENACAO', 'GESTOR', 'ADMIN')
  @ApiOperation({
    summary: 'Indicadores gerenciais de validação, vínculos e taxa de faltas',
  })
  obterIndicadores(@CurrentUser() user: AuthenticatedUser) {
    return this.auditoriaService.obterIndicadores(user);
  }
}

@Module({
  controllers: [AuditoriaController],
  providers: [AuditoriaService],
  exports: [AuditoriaService],
})
export class AuditoriaModule {}
