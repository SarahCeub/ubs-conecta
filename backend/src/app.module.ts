import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CommonModule } from './common/common.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { AgendaModule } from './modules/agenda/agenda.module';
import { AgendamentoModule } from './modules/agendamento/agendamento.module';
import { AuditoriaModule } from './modules/auditoria/auditoria.module';
import { CidadaoModule } from './modules/cidadao/cidadao.module';
import { HealthModule } from './modules/health/health.module';
import { IdentidadeModule } from './modules/identidade/identidade.module';
import { MedicoModule } from './modules/medico/medico.module';
import { NotificacoesModule } from './modules/notificacoes/notificacoes.module';
import { TerritorioModule } from './modules/territorio/territorio.module';
import { TransferenciaModule } from './modules/transferencia/transferencia.module';
import { UnidadesModule } from './modules/unidades/unidades.module';
import { ValidacaoModule } from './modules/validacao/validacao.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    PrismaModule,
    CommonModule,
    HealthModule,
    IdentidadeModule,
    CidadaoModule,
    TerritorioModule,
    ValidacaoModule,
    TransferenciaModule,
    UnidadesModule,
    AgendaModule,
    AgendamentoModule,
    MedicoModule,
    NotificacoesModule,
    AuditoriaModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
