import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { IdentidadeController } from './identidade.controller';
import { IdentidadeService } from './identidade.service';
import { JwtStrategy } from './jwt.strategy';

@Module({
  imports: [
    PassportModule,
    AuditoriaModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret:
          config.get<string>('JWT_ACCESS_SECRET') ??
          'ubs-conecta-dev-access-secret-trocar-em-prod-32bytes',
        signOptions: { expiresIn: '15m' },
      }),
    }),
  ],
  controllers: [IdentidadeController],
  providers: [IdentidadeService, JwtStrategy],
  exports: [IdentidadeService],
})
export class IdentidadeModule {}
