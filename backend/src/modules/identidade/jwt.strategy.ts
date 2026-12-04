import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey:
        configService.get<string>('JWT_ACCESS_SECRET') ??
        'ubs-conecta-dev-access-secret-trocar-em-prod-32bytes',
    });
  }

  async validate(payload: AuthenticatedUser): Promise<AuthenticatedUser> {
    const user = await this.prisma.usuario.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        nomeCompleto: true,
        perfil: true,
        nivelGovBr: true,
        ubsId: true,
        microareaId: true,
        ativo: true,
      },
    });
    if (!user || !user.ativo) {
      throw new UnauthorizedException('Usuário inativo ou não encontrado.');
    }
    return {
      sub: user.id,
      email: user.email,
      nomeCompleto: user.nomeCompleto,
      perfil: user.perfil as AuthenticatedUser['perfil'],
      nivelGovBr: user.nivelGovBr,
      ubsId: user.ubsId,
      microareaId: user.microareaId,
    };
  }
}
