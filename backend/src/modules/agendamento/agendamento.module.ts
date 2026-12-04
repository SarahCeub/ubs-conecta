import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { IsIn, IsOptional, IsString } from 'class-validator';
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

export class CriarAgendamentoDto {
  @ApiProperty()
  @IsString()
  ubsId!: string;

  @ApiProperty()
  @IsString()
  profissionalId!: string;

  @ApiProperty({ example: '2026-12-07T09:00:00.000Z' })
  @IsString()
  dataHoraInicio!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dependenteId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observacoes?: string;

  @ApiPropertyOptional({ description: 'Usado pela recepção ao agendar para um cidadão' })
  @IsOptional()
  @IsString()
  cidadaoId?: string;
}

export class AtualizarStatusAgendamentoDto {
  @ApiProperty({ enum: ['PRESENTE', 'FALTA', 'CANCELADA'] })
  @IsIn(['PRESENTE', 'FALTA', 'CANCELADA'])
  status!: 'PRESENTE' | 'FALTA' | 'CANCELADA';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observacoes?: string;
}

@Injectable()
export class AgendamentoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificacoesService: NotificacoesService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async listarHorariosLivres(
    ubsId: string,
    dataStr: string,
    especialidade?: string,
  ) {
    const dataBase = new Date(`${dataStr}T00:00:00.000Z`);
    if (Number.isNaN(dataBase.getTime())) {
      throw new BadRequestException('Data inválida. Use YYYY-MM-DD.');
    }

    const diaSemana = dataBase.getUTCDay();
    const escalas = await this.prisma.escalaAgenda.findMany({
      where: {
        ubsId,
        diaSemana,
        bloqueado: false,
        profissional: {
          ativo: true,
          especialidade: especialidade || undefined,
        },
      },
      include: {
        profissional: true,
      },
    });

    const inicioDia = new Date(`${dataStr}T00:00:00.000Z`);
    const fimDia = new Date(`${dataStr}T23:59:59.999Z`);

    const agendamentosDia = await this.prisma.agendamento.findMany({
      where: {
        ubsId,
        status: { in: ['CONFIRMADA', 'PRESENTE'] },
        dataHoraInicio: { gte: inicioDia, lte: fimDia },
      },
      select: { slotTrava: true },
    });

    const ocupados = new Set(
      agendamentosDia.map((a) => a.slotTrava).filter(Boolean),
    );

    const slots: Array<{
      profissionalId: string;
      profissionalNome: string;
      especialidade: string;
      conselho: string;
      dataHoraInicio: string;
      dataHoraFim: string;
      tipoAtendimento: string;
      disponivel: boolean;
    }> = [];

    for (const escala of escalas) {
      const [hIni, mIni] = escala.horaInicio.split(':').map(Number);
      const [hFim, mFim] = escala.horaFim.split(':').map(Number);
      let cursorMin = hIni * 60 + mIni;
      const fimMin = hFim * 60 + mFim;

      while (cursorMin + escala.duracaoMinutos <= fimMin) {
        const hh = Math.floor(cursorMin / 60)
          .toString()
          .padStart(2, '0');
        const mm = (cursorMin % 60).toString().padStart(2, '0');
        const inicioIso = new Date(`${dataStr}T${hh}:${mm}:00.000Z`).toISOString();
        const fimIso = new Date(
          new Date(inicioIso).getTime() + escala.duracaoMinutos * 60000,
        ).toISOString();
        const trava = `${escala.profissionalId}_${inicioIso}`;

        slots.push({
          profissionalId: escala.profissionalId,
          profissionalNome: escala.profissional.nomeCompleto,
          especialidade: escala.profissional.especialidade,
          conselho: `${escala.profissional.conselho} ${escala.profissional.registroConselho}`,
          dataHoraInicio: inicioIso,
          dataHoraFim: fimIso,
          tipoAtendimento: escala.tipoAtendimento,
          disponivel: !ocupados.has(trava),
        });

        cursorMin += escala.duracaoMinutos;
      }
    }

    return slots.sort((a, b) =>
      a.dataHoraInicio.localeCompare(b.dataHoraInicio),
    );
  }

  async criarAgendamento(user: AuthenticatedUser, dto: CriarAgendamentoDto) {
    let cidadaoId = dto.cidadaoId;
    if (user.perfil === 'CIDADAO') {
      const cidadao = await this.prisma.cidadao.findUnique({
        where: { usuarioId: user.sub },
      });
      if (!cidadao) throw new NotFoundException('Cadastro de cidadão não encontrado.');
      cidadaoId = cidadao.id;
    } else if (!cidadaoId) {
      throw new BadRequestException('Informe cidadaoId ao agendar pela recepção.');
    }

    // Regra de negócio central (seção 3.3): só agenda consulta quem tem vínculo ativo com a UBS
    const vinculoAtivo = await this.prisma.vinculo.findFirst({
      where: {
        cidadaoId,
        ubsId: dto.ubsId,
        status: 'ATIVO',
      },
    });
    if (!vinculoAtivo) {
      throw new ForbiddenException(
        'Agendamento permitido apenas para cidadãos com vínculo ativo nesta UBS.',
      );
    }

    // Limite de agendamentos simultâneos (seção 2.2)
    const ativos = await this.prisma.agendamento.count({
      where: {
        cidadaoId,
        status: 'CONFIRMADA',
        dataHoraInicio: { gte: new Date() },
      },
    });
    if (ativos >= 3) {
      throw new BadRequestException(
        'Limite máximo de 3 agendamentos simultâneos atingido.',
      );
    }

    const profissional = await this.prisma.profissional.findUnique({
      where: { id: dto.profissionalId },
    });
    if (!profissional || profissional.ubsId !== dto.ubsId) {
      throw new NotFoundException('Profissional não encontrado nesta UBS.');
    }

    const inicio = new Date(dto.dataHoraInicio);
    if (Number.isNaN(inicio.getTime())) {
      throw new BadRequestException('Data/hora inválida.');
    }
    const fim = new Date(inicio.getTime() + 30 * 60000);
    const slotTrava = `${profissional.id}_${inicio.toISOString()}`;

    const cidadaoRecord = await this.prisma.cidadao.findUnique({
      where: { id: cidadaoId },
    });

    try {
      const agendamento = await this.prisma.$transaction(async (tx) => {
        const created = await tx.agendamento.create({
          data: {
            cidadaoId: cidadaoId!,
            dependenteId: dto.dependenteId ?? null,
            ubsId: dto.ubsId,
            profissionalId: profissional.id,
            especialidade: profissional.especialidade,
            dataHoraInicio: inicio,
            dataHoraFim: fim,
            slotTrava,
            status: 'CONFIRMADA',
            observacoes: dto.observacoes ?? null,
            criadoPorId: user.sub,
          },
          include: {
            ubs: { select: { id: true, nome: true } },
            profissional: {
              select: { id: true, nomeCompleto: true, especialidade: true },
            },
            dependente: { select: { id: true, nomeCompleto: true } },
          },
        });

        if (cidadaoRecord) {
          await tx.notificacaoOutbox.create({
            data: {
              evento: 'consulta.agendada',
              agregadoTipo: 'Agendamento',
              agregadoId: created.id,
              destinatarioUsuarioId: cidadaoRecord.usuarioId,
              canal: 'IN_APP',
              titulo: `Consulta confirmada — ${profissional.especialidade}`,
              mensagem: `Agendamento com ${profissional.nomeCompleto} em ${inicio.toLocaleString('pt-BR')} na ${created.ubs.nome}.`,
              payloadJson: JSON.stringify({ agendamentoId: created.id }),
            },
          });
        }

        return created;
      });

      await this.auditoriaService.registrar({
        atorUsuarioId: user.sub,
        atorPerfil: user.perfil,
        ubsId: dto.ubsId,
        acao: 'CRIAR_AGENDAMENTO',
        entidade: 'Agendamento',
        entidadeId: agendamento.id,
        cidadaoAlvoId: cidadaoRecord?.usuarioId ?? null,
      });

      return agendamento;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'Este horário acabou de ser reservado por outro cidadão.',
        );
      }
      throw err;
    }
  }

  async meusAgendamentos(user: AuthenticatedUser) {
    const cidadao = await this.prisma.cidadao.findUnique({
      where: { usuarioId: user.sub },
    });
    if (!cidadao) return [];

    return this.prisma.agendamento.findMany({
      where: { cidadaoId: cidadao.id },
      orderBy: { dataHoraInicio: 'desc' },
      include: {
        ubs: { select: { id: true, nome: true, logradouro: true, numero: true } },
        profissional: {
          select: { id: true, nomeCompleto: true, especialidade: true },
        },
        dependente: { select: { id: true, nomeCompleto: true } },
      },
    });
  }

  async agendaDoDiaUbs(ubsId: string, dataStr?: string) {
    const dia = dataStr ?? new Date().toISOString().slice(0, 10);
    const inicio = new Date(`${dia}T00:00:00.000Z`);
    const fim = new Date(`${dia}T23:59:59.999Z`);

    return this.prisma.agendamento.findMany({
      where: {
        ubsId,
        dataHoraInicio: { gte: inicio, lte: fim },
      },
      orderBy: { dataHoraInicio: 'asc' },
      include: {
        cidadao: {
          include: { usuario: { select: { id: true, nomeCompleto: true } } },
        },
        dependente: { select: { id: true, nomeCompleto: true } },
        profissional: {
          select: { id: true, nomeCompleto: true, especialidade: true },
        },
      },
    });
  }

  async atualizarStatus(
    user: AuthenticatedUser,
    agendamentoId: string,
    dto: AtualizarStatusAgendamentoDto,
  ) {
    const ag = await this.prisma.agendamento.findUnique({
      where: { id: agendamentoId },
      include: { cidadao: true },
    });
    if (!ag) throw new NotFoundException('Agendamento não encontrado.');

    if (user.perfil === 'CIDADAO') {
      if (ag.cidadao.usuarioId !== user.sub) {
        throw new ForbiddenException('Sem permissão para alterar este agendamento.');
      }
      if (dto.status !== 'CANCELADA') {
        throw new ForbiddenException('Cidadão só pode cancelar o próprio agendamento.');
      }
    }

    const updated = await this.prisma.agendamento.update({
      where: { id: ag.id },
      data: {
        status: dto.status,
        slotTrava: dto.status === 'CANCELADA' ? null : ag.slotTrava,
        observacoes: dto.observacoes ?? ag.observacoes,
      },
    });

    if (dto.status === 'CANCELADA') {
      await this.notificacoesService.publicar({
        evento: 'consulta.cancelada',
        agregadoTipo: 'Agendamento',
        agregadoId: ag.id,
        destinatarioUsuarioId: ag.cidadao.usuarioId,
        titulo: 'Consulta cancelada',
        mensagem: 'O horário foi liberado para outros cidadãos na agenda da UBS.',
      });
    }

    await this.auditoriaService.registrar({
      atorUsuarioId: user.sub,
      atorPerfil: user.perfil,
      ubsId: ag.ubsId,
      acao: `AGENDAMENTO_${dto.status}`,
      entidade: 'Agendamento',
      entidadeId: ag.id,
      cidadaoAlvoId: ag.cidadao.usuarioId,
    });

    return updated;
  }
}

@ApiTags('Agendamento de Consultas')
@ApiBearerAuth()
@Controller('agendamento')
@UseGuards(RolesGuard)
export class AgendamentoController {
  constructor(private readonly agendamentoService: AgendamentoService) {}

  @Get('ubs/:ubsId/horarios')
  @ApiOperation({ summary: 'Consulta horários livres por UBS, data e especialidade' })
  @ApiQuery({ name: 'data', required: true, example: '2026-12-07' })
  @ApiQuery({ name: 'especialidade', required: false })
  horarios(
    @Param('ubsId') ubsId: string,
    @Query('data') data: string,
    @Query('especialidade') especialidade?: string,
  ) {
    return this.agendamentoService.listarHorariosLivres(
      ubsId,
      data,
      especialidade,
    );
  }

  @Post()
  @ApiOperation({ summary: 'Reserva consulta garantindo vínculo ativo e unicidade do horário' })
  criar(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CriarAgendamentoDto,
  ) {
    return this.agendamentoService.criarAgendamento(user, dto);
  }

  @Get('meus')
  @ApiOperation({ summary: 'Lista agendamentos do cidadão autenticado' })
  meus(@CurrentUser() user: AuthenticatedUser) {
    return this.agendamentoService.meusAgendamentos(user);
  }

  @Roles('RECEPCAO', 'PROFISSIONAL', 'COORDENACAO', 'GESTOR', 'ADMIN')
  @Get('ubs/:ubsId/dia')
  @ApiOperation({ summary: 'Visão consolidada da agenda do dia da UBS' })
  @ApiQuery({ name: 'data', required: false })
  agendaDia(@Param('ubsId') ubsId: string, @Query('data') data?: string) {
    return this.agendamentoService.agendaDoDiaUbs(ubsId, data);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Cancela consulta ou registra presença/falta' })
  atualizarStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AtualizarStatusAgendamentoDto,
  ) {
    return this.agendamentoService.atualizarStatus(user, id, dto);
  }
}

@Module({
  imports: [NotificacoesModule, AuditoriaModule],
  controllers: [AgendamentoController],
  providers: [AgendamentoService],
})
export class AgendamentoModule {}
