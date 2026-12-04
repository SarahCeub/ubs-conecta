import {
  Body,
  Controller,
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
  ApiTags,
} from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import {
  AuthenticatedUser,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../prisma/prisma.service';
import {
  NotificacoesModule,
  NotificacoesService,
} from '../notificacoes/notificacoes.module';

export class CriarEscalaDto {
  @ApiProperty()
  @IsString()
  profissionalId!: string;

  @ApiProperty()
  @IsString()
  ubsId!: string;

  @ApiProperty({ example: 1, description: '0=Domingo .. 6=Sábado' })
  @IsInt()
  @Min(0)
  @Max(6)
  diaSemana!: number;

  @ApiProperty({ example: '08:00' })
  @IsString()
  horaInicio!: string;

  @ApiProperty({ example: '12:00' })
  @IsString()
  horaFim!: string;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @IsInt()
  @Min(10)
  duracaoMinutos?: number;

  @ApiPropertyOptional({ example: 'CONSULTA_PROGRAMADA' })
  @IsOptional()
  @IsString()
  tipoAtendimento?: string;
}

export class BloquearEscalaDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  bloqueado!: boolean;

  @ApiPropertyOptional({ example: 'Férias regulamentares' })
  @IsOptional()
  @IsString()
  motivoBloqueio?: string;
}

@Injectable()
export class AgendaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificacoesService: NotificacoesService,
  ) {}

  listarProfissionais(ubsId?: string) {
    return this.prisma.profissional.findMany({
      where: {
        ativo: true,
        ubsId: ubsId || undefined,
      },
      include: {
        ubs: { select: { id: true, nome: true } },
        escalas: { orderBy: [{ diaSemana: 'asc' }, { horaInicio: 'asc' }] },
      },
      orderBy: { nomeCompleto: 'asc' },
    });
  }

  criarEscala(dto: CriarEscalaDto) {
    return this.prisma.escalaAgenda.create({
      data: {
        profissionalId: dto.profissionalId,
        ubsId: dto.ubsId,
        diaSemana: dto.diaSemana,
        horaInicio: dto.horaInicio,
        horaFim: dto.horaFim,
        duracaoMinutos: dto.duracaoMinutos ?? 30,
        tipoAtendimento: dto.tipoAtendimento ?? 'CONSULTA_PROGRAMADA',
      },
    });
  }

  async atualizarBloqueio(
    escalaId: string,
    dto: BloquearEscalaDto,
    user: AuthenticatedUser,
  ) {
    const escala = await this.prisma.escalaAgenda.findUnique({
      where: { id: escalaId },
      include: { profissional: true },
    });
    if (!escala) throw new NotFoundException('Escala não encontrada.');

    const updated = await this.prisma.escalaAgenda.update({
      where: { id: escalaId },
      data: {
        bloqueado: dto.bloqueado,
        motivoBloqueio: dto.bloqueado ? (dto.motivoBloqueio ?? 'Bloqueio administrativo') : null,
      },
    });

    if (dto.bloqueado) {
      await this.notificacoesService.publicar({
        evento: 'agenda.bloqueada',
        agregadoTipo: 'EscalaAgenda',
        agregadoId: escala.id,
        destinatarioUsuarioId: user.sub,
        titulo: 'Bloqueio de agenda registrado',
        mensagem: `Escala de ${escala.profissional.nomeCompleto} bloqueada (${updated.motivoBloqueio}).`,
      });
    }

    return updated;
  }
}

@ApiTags('Agenda dos Profissionais')
@ApiBearerAuth()
@Controller('agenda')
@UseGuards(RolesGuard)
export class AgendaController {
  constructor(private readonly agendaService: AgendaService) {}

  @Get('profissionais')
  @ApiOperation({ summary: 'Lista profissionais e escalas por UBS' })
  listarProfissionais(@Query('ubsId') ubsId?: string) {
    return this.agendaService.listarProfissionais(ubsId);
  }

  @Roles('COORDENACAO', 'GESTOR', 'ADMIN')
  @Post('escalas')
  @ApiOperation({ summary: 'Cria escala de atendimento para um profissional' })
  criarEscala(@Body() dto: CriarEscalaDto) {
    return this.agendaService.criarEscala(dto);
  }

  @Roles('PROFISSIONAL', 'COORDENACAO', 'RECEPCAO', 'GESTOR', 'ADMIN')
  @Patch('escalas/:id/bloqueio')
  @ApiOperation({ summary: 'Bloqueia ou desbloqueia escala (férias, licença, reunião)' })
  atualizarBloqueio(
    @Param('id') id: string,
    @Body() dto: BloquearEscalaDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.agendaService.atualizarBloqueio(id, dto, user);
  }
}

@Module({
  imports: [NotificacoesModule],
  controllers: [AgendaController],
  providers: [AgendaService],
  exports: [AgendaService],
})
export class AgendaModule {}
