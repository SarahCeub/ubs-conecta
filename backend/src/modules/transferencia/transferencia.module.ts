import {
  BadRequestException,
  Body,
  Controller,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditoriaModule, AuditoriaService } from '../auditoria/auditoria.module';
import {
  CriarSolicitacaoValidacaoDto,
  ValidacaoModule,
  ValidacaoService,
} from '../validacao/validacao.module';

@Injectable()
export class TransferenciaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly validacaoService: ValidacaoService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  solicitarTransferencia(
    user: AuthenticatedUser,
    dto: CriarSolicitacaoValidacaoDto,
  ) {
    return this.validacaoService.criarSolicitacao(user, dto, 'TRANSFERENCIA');
  }

  async aprovarTransferencia(
    user: AuthenticatedUser,
    solicitacaoId: string,
    justificativa?: string,
  ) {
    const sol = await this.prisma.solicitacaoValidacao.findUnique({
      where: { id: solicitacaoId },
      include: { cidadao: true },
    });
    if (!sol || sol.tipo !== 'TRANSFERENCIA') {
      throw new NotFoundException('Solicitação de transferência não encontrada.');
    }
    if (!sol.ubsDestinoId) {
      throw new BadRequestException('UBS de destino não identificada.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const vinculoAnterior = await tx.vinculo.findFirst({
        where: { cidadaoId: sol.cidadaoId, status: 'ATIVO' },
      });

      if (vinculoAnterior) {
        await tx.vinculo.update({
          where: { id: vinculoAnterior.id },
          data: {
            status: 'ENCERRADO',
            motivoEncerramento: 'Transferência de UBS aprovada',
            fimEm: new Date(),
          },
        });

        // Remaneja/cancela consultas futuras na UBS de origem liberando a trava de horário
        const consultasFuturas = await tx.agendamento.findMany({
          where: {
            cidadaoId: sol.cidadaoId,
            ubsId: vinculoAnterior.ubsId,
            status: 'CONFIRMADA',
            dataHoraInicio: { gte: new Date() },
          },
        });

        for (const consulta of consultasFuturas) {
          await tx.agendamento.update({
            where: { id: consulta.id },
            data: {
              status: 'REMANEJADA',
              slotTrava: null,
              observacoes:
                'Cancelada automaticamente devido à transferência de UBS.',
            },
          });
        }
      }

      const novoVinculo = await tx.vinculo.create({
        data: {
          cidadaoId: sol.cidadaoId,
          ubsId: sol.ubsDestinoId!,
          microareaId: sol.microareaSugeridaId,
          status: 'ATIVO',
        },
      });

      const updatedSol = await tx.solicitacaoValidacao.update({
        where: { id: sol.id },
        data: {
          status: 'APROVADA',
          justificativaParecer:
            justificativa ?? 'Transferência de UBS aprovada com remanejamento.',
          analisadoPorId: user.sub,
        },
      });

      await tx.notificacaoOutbox.create({
        data: {
          evento: 'transferencia.concluida',
          agregadoTipo: 'SolicitacaoValidacao',
          agregadoId: sol.id,
          destinatarioUsuarioId: sol.cidadao.usuarioId,
          canal: 'IN_APP',
          titulo: `Transferência concluída (${sol.protocolo})`,
          mensagem:
            'Seu vínculo foi transferido para a nova UBS. Consultas futuras na unidade anterior foram liberadas.',
          payloadJson: JSON.stringify({ novoVinculoId: novoVinculo.id }),
        },
      });

      return { solicitacao: updatedSol, novoVinculo };
    });

    await this.auditoriaService.registrar({
      atorUsuarioId: user.sub,
      atorPerfil: user.perfil,
      ubsId: sol.ubsDestinoId,
      acao: 'APROVAR_TRANSFERENCIA_UBS',
      entidade: 'SolicitacaoValidacao',
      entidadeId: sol.id,
      cidadaoAlvoId: sol.cidadao.usuarioId,
    });

    return result;
  }
}

@ApiTags('Transferência de UBS')
@ApiBearerAuth()
@Controller('transferencias')
@UseGuards(RolesGuard)
export class TransferenciaController {
  constructor(private readonly transferenciaService: TransferenciaService) {}

  @Post()
  @ApiOperation({ summary: 'Solicita transferência de UBS após mudança de endereço' })
  solicitar(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CriarSolicitacaoValidacaoDto,
  ) {
    return this.transferenciaService.solicitarTransferencia(user, dto);
  }

  @Roles('ACS', 'RECEPCAO', 'COORDENACAO', 'GESTOR', 'ADMIN')
  @Patch(':id/aprovar')
  @ApiOperation({
    summary:
      'Aprova transferência encerrando vínculo de origem e atualizando consultas futuras',
  })
  aprovar(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body('justificativa') justificativa?: string,
  ) {
    return this.transferenciaService.aprovarTransferencia(
      user,
      id,
      justificativa,
    );
  }
}

@Module({
  imports: [ValidacaoModule, AuditoriaModule],
  controllers: [TransferenciaController],
  providers: [TransferenciaService],
})
export class TransferenciaModule {}
