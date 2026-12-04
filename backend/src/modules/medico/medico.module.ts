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
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  AuthenticatedUser,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { CryptoService } from '../../common/crypto/crypto.service';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditoriaModule, AuditoriaService } from '../auditoria/auditoria.module';

export class RegistrarAtendimentoDto {
  @ApiProperty({ enum: ['PRESENTE', 'REALIZADA', 'FALTA'] })
  @IsIn(['PRESENTE', 'REALIZADA', 'FALTA'])
  status!: 'PRESENTE' | 'REALIZADA' | 'FALTA';

  @ApiPropertyOptional({ description: 'Anotação do atendimento (evolução)' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  anotacaoAtendimento?: string;
}

/** Data de hoje no fuso de Brasília (o sistema grava horários locais como UTC "de parede"). */
function hojeEmBrasilia(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
}

function calcularIdade(dataNascimento?: string | null): number | null {
  if (!dataNascimento) return null;
  const [a, m, d] = dataNascimento.split('-').map(Number);
  const [ha, hm, hd] = hojeEmBrasilia().split('-').map(Number);
  let idade = ha - a;
  if (hm < m || (hm === m && hd < d)) idade--;
  return idade;
}

@Injectable()
export class MedicoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly auditoria: AuditoriaService,
  ) {}

  private async profissionalDoUsuario(user: AuthenticatedUser) {
    const profissional = await this.prisma.profissional.findUnique({
      where: { usuarioId: user.sub },
      include: { ubs: { select: { id: true, nome: true } } },
    });
    if (!profissional) {
      throw new ForbiddenException('Usuário não está cadastrado como profissional de saúde.');
    }
    return profissional;
  }

  private mascarar(valorCifrado: string | null, visiveis = 4): string | null {
    if (!valorCifrado) return null;
    try {
      const valor = this.crypto.decrypt(valorCifrado);
      return `${'•'.repeat(Math.max(valor.length - visiveis, 0))}${valor.slice(-visiveis)}`;
    } catch {
      return null;
    }
  }

  async agendaDoDia(user: AuthenticatedUser, dataStr?: string) {
    const dia = dataStr ?? hojeEmBrasilia();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) {
      throw new BadRequestException('Data inválida. Use YYYY-MM-DD.');
    }
    const profissional = await this.profissionalDoUsuario(user);

    const agendamentos = await this.prisma.agendamento.findMany({
      where: {
        profissionalId: profissional.id,
        status: { notIn: ['CANCELADA', 'REMANEJADA'] },
        dataHoraInicio: {
          gte: new Date(`${dia}T00:00:00.000Z`),
          lte: new Date(`${dia}T23:59:59.999Z`),
        },
      },
      orderBy: { dataHoraInicio: 'asc' },
      include: {
        dependente: true,
        cidadao: {
          include: {
            usuario: { select: { nomeCompleto: true } },
            vinculos: {
              where: { status: 'ATIVO' },
              include: { microarea: { select: { codigo: true, nome: true } } },
            },
          },
        },
      },
    });

    const consultas = await Promise.all(
      agendamentos.map(async (ag) => {
        const c = ag.cidadao;
        const historico = await this.prisma.agendamento.findMany({
          where: {
            profissionalId: profissional.id,
            cidadaoId: ag.cidadaoId,
            dependenteId: ag.dependenteId,
            dataHoraInicio: { lt: ag.dataHoraInicio },
            status: { in: ['REALIZADA', 'FALTA'] },
          },
          orderBy: { dataHoraInicio: 'desc' },
          take: 3,
          select: {
            id: true,
            dataHoraInicio: true,
            status: true,
            observacoes: true,
            anotacaoAtendimento: true,
          },
        });

        const ehDependente = Boolean(ag.dependente);
        const vinculo = c.vinculos[0];
        return {
          id: ag.id,
          dataHoraInicio: ag.dataHoraInicio,
          dataHoraFim: ag.dataHoraFim,
          status: ag.status,
          tipoAtendimento: ag.tipoAtendimento,
          motivo: ag.observacoes,
          anotacaoAtendimento: ag.anotacaoAtendimento,
          atendidoEm: ag.atendidoEm,
          paciente: {
            nome: ehDependente ? ag.dependente!.nomeCompleto : c.usuario.nomeCompleto,
            dataNascimento: ehDependente ? ag.dependente!.dataNascimento : c.dataNascimento,
            idade: calcularIdade(ehDependente ? ag.dependente!.dataNascimento : c.dataNascimento),
            sexo: ehDependente ? null : c.sexo,
            ehDependente,
            parentesco: ag.dependente?.parentesco ?? null,
            responsavel: ehDependente ? c.usuario.nomeCompleto : null,
            cnsMascarado: this.mascarar(ehDependente ? ag.dependente!.cnsEncrypted : c.cnsEncrypted),
            telefoneMascarado: this.mascarar(c.telefoneEncrypted),
            endereco: [c.logradouro, c.numero, c.bairro].filter(Boolean).join(', ') || null,
            microarea: vinculo?.microarea
              ? `${vinculo.microarea.codigo} — ${vinculo.microarea.nome}`
              : null,
            // O resumo clínico cadastrado é do titular; para dependentes não é exibido
            alergias: ehDependente ? null : c.alergias,
            condicoesCronicas: ehDependente ? null : c.condicoesCronicas,
            medicamentosEmUso: ehDependente ? null : c.medicamentosEmUso,
            observacoesClinicas: ehDependente ? null : c.observacoesClinicas,
          },
          historico,
        };
      }),
    );

    await this.auditoria.registrar({
      atorUsuarioId: user.sub,
      atorPerfil: user.perfil,
      ubsId: profissional.ubsId,
      acao: 'VISUALIZAR_AGENDA_MEDICA',
      entidade: 'Profissional',
      entidadeId: profissional.id,
      detalhes: { data: dia, totalConsultas: consultas.length },
    });

    return {
      data: dia,
      hoje: hojeEmBrasilia(),
      profissional: {
        id: profissional.id,
        nome: profissional.nomeCompleto,
        especialidade: profissional.especialidade,
        conselho: `${profissional.conselho} ${profissional.registroConselho}`,
        ubs: profissional.ubs.nome,
      },
      consultas,
    };
  }

  async registrarAtendimento(
    user: AuthenticatedUser,
    agendamentoId: string,
    dto: RegistrarAtendimentoDto,
  ) {
    const profissional = await this.profissionalDoUsuario(user);
    const ag = await this.prisma.agendamento.findUnique({
      where: { id: agendamentoId },
      include: { cidadao: { select: { usuarioId: true } } },
    });
    if (!ag) throw new NotFoundException('Agendamento não encontrado.');
    if (ag.profissionalId !== profissional.id) {
      throw new ForbiddenException('Esta consulta não está na sua agenda.');
    }
    if (['CANCELADA', 'REMANEJADA'].includes(ag.status)) {
      throw new BadRequestException('Consulta cancelada ou remanejada não pode ser atendida.');
    }

    const atualizado = await this.prisma.agendamento.update({
      where: { id: ag.id },
      data: {
        status: dto.status,
        anotacaoAtendimento: dto.anotacaoAtendimento ?? ag.anotacaoAtendimento,
        atendidoEm: dto.status === 'REALIZADA' ? new Date() : ag.atendidoEm,
      },
      select: { id: true, status: true, anotacaoAtendimento: true, atendidoEm: true },
    });

    await this.auditoria.registrar({
      atorUsuarioId: user.sub,
      atorPerfil: user.perfil,
      ubsId: ag.ubsId,
      acao: `ATENDIMENTO_${dto.status}`,
      entidade: 'Agendamento',
      entidadeId: ag.id,
      cidadaoAlvoId: ag.cidadao.usuarioId,
    });

    return atualizado;
  }
}

@ApiTags('Área do Médico')
@ApiBearerAuth()
@Controller('medico')
@UseGuards(RolesGuard)
@Roles('PROFISSIONAL')
export class MedicoController {
  constructor(private readonly medicoService: MedicoService) {}

  @Get('agenda')
  @ApiOperation({ summary: 'Consultas do dia do profissional logado, com resumo de cada paciente' })
  @ApiQuery({ name: 'data', required: false, example: '2026-12-07' })
  agenda(@CurrentUser() user: AuthenticatedUser, @Query('data') data?: string) {
    return this.medicoService.agendaDoDia(user, data);
  }

  @Patch('consultas/:id')
  @ApiOperation({ summary: 'Registra presença, falta ou conclusão do atendimento com anotação' })
  registrar(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: RegistrarAtendimentoDto,
  ) {
    return this.medicoService.registrarAtendimento(user, id, dto);
  }
}

@Module({
  imports: [AuditoriaModule],
  controllers: [MedicoController],
  providers: [MedicoService],
})
export class MedicoModule {}
