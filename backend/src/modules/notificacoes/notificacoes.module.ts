import {
  Controller,
  Get,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';

export interface PublicarEventoInput {
  evento: string;
  agregadoTipo: string;
  agregadoId: string;
  destinatarioUsuarioId: string;
  canal?: 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP';
  titulo: string;
  mensagem: string;
  payload?: Record<string, unknown>;
}

@Injectable()
export class NotificacoesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificacoesService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    // Worker leve em memória processando a tabela outbox periodicamente
    if (process.env.NODE_ENV !== 'test') {
      this.timer = setInterval(() => {
        void this.processarOutboxPendente();
      }, 4000);
    }
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async publicar(input: PublicarEventoInput) {
    return this.prisma.notificacaoOutbox.create({
      data: {
        evento: input.evento,
        agregadoTipo: input.agregadoTipo,
        agregadoId: input.agregadoId,
        destinatarioUsuarioId: input.destinatarioUsuarioId,
        canal: input.canal ?? 'IN_APP',
        titulo: input.titulo,
        mensagem: input.mensagem,
        payloadJson: JSON.stringify(input.payload ?? {}),
        status: 'PENDENTE',
      },
    });
  }

  async processarOutboxPendente(): Promise<number> {
    const pendentes = await this.prisma.notificacaoOutbox.findMany({
      where: { status: 'PENDENTE' },
      take: 25,
      orderBy: { criadoEm: 'asc' },
    });

    for (const item of pendentes) {
      try {
        await this.prisma.notificacaoOutbox.update({
          where: { id: item.id },
          data: {
            status: 'PROCESSADA',
            tentativas: { increment: 1 },
            processadaEm: new Date(),
          },
        });
      } catch (err) {
        this.logger.warn(
          `Falha ao processar outbox ${item.id}: ${(err as Error).message}`,
        );
        await this.prisma.notificacaoOutbox.update({
          where: { id: item.id },
          data: {
            tentativas: { increment: 1 },
            status: item.tentativas >= 4 ? 'FALHA' : 'PENDENTE',
          },
        });
      }
    }
    return pendentes.length;
  }

  async minhasNotificacoes(usuarioId: string) {
    return this.prisma.notificacaoOutbox.findMany({
      where: { destinatarioUsuarioId: usuarioId },
      orderBy: { criadoEm: 'desc' },
      take: 30,
    });
  }
}

@ApiTags('Notificações')
@ApiBearerAuth()
@Controller('notificacoes')
export class NotificacoesController {
  constructor(private readonly notificacoesService: NotificacoesService) {}

  @Get('minhas')
  @ApiOperation({ summary: 'Lista avisos e notificações do usuário autenticado' })
  minhas(@CurrentUser() user: AuthenticatedUser) {
    return this.notificacoesService.minhasNotificacoes(user.sub);
  }
}

@Module({
  controllers: [NotificacoesController],
  providers: [NotificacoesService],
  exports: [NotificacoesService],
})
export class NotificacoesModule {}
