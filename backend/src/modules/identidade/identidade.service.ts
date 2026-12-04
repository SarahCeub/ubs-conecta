import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'crypto';
import { CryptoService } from '../../common/crypto/crypto.service';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.module';
import { CadastroCidadaoDto, GovBrLoginDto, LoginDto } from './identidade.dto';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class IdentidadeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async cadastrarCidadao(dto: CadastroCidadaoDto, meta: RequestMeta) {
    if (!dto.consentimentoLgpd) {
      throw new BadRequestException(
        'É necessário aceitar o termo de transparência e tratamento de dados (LGPD).',
      );
    }

    const cpfDigits = dto.cpf.replace(/\D/g, '');
    const cpfHash = this.cryptoService.hashLookup(cpfDigits);
    const emailNorm = dto.email.trim().toLowerCase();

    const existente = await this.prisma.usuario.findFirst({
      where: { OR: [{ email: emailNorm }, { cpfHash }] },
    });
    if (existente) {
      throw new ConflictException('Já existe um usuário cadastrado com este CPF ou e-mail.');
    }

    const usuario = await this.prisma.$transaction(async (tx) => {
      const novoUsuario = await tx.usuario.create({
        data: {
          email: emailNorm,
          cpfHash,
          cpfEncrypted: this.cryptoService.encrypt(cpfDigits),
          senhaHash: this.cryptoService.hashPassword(dto.senha),
          nomeCompleto: dto.nomeCompleto.trim(),
          perfil: 'CIDADAO',
          nivelGovBr: 'CONTA_LOCAL',
        },
      });

      await tx.cidadao.create({
        data: {
          usuarioId: novoUsuario.id,
          telefoneEncrypted: dto.telefone
            ? this.cryptoService.encrypt(dto.telefone)
            : null,
          consentimentoLgpdEm: new Date(),
        },
      });

      return novoUsuario;
    });

    await this.auditoriaService.registrar({
      atorUsuarioId: usuario.id,
      atorPerfil: usuario.perfil,
      acao: 'CADASTRO_CIDADAO',
      entidade: 'Usuario',
      entidadeId: usuario.id,
      cidadaoAlvoId: usuario.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return this.emitirTokens(usuario, meta);
  }

  async login(dto: LoginDto, meta: RequestMeta) {
    const identificador = dto.identificador.trim();
    const isEmail = identificador.includes('@');
    const usuario = await this.prisma.usuario.findFirst({
      where: isEmail
        ? { email: identificador.toLowerCase() }
        : { cpfHash: this.cryptoService.hashLookup(identificador) },
    });

    if (!usuario || !usuario.ativo) {
      throw new UnauthorizedException('Credenciais inválidas.');
    }

    const senhaOk = this.cryptoService.verifyPassword(dto.senha, usuario.senhaHash);
    if (!senhaOk) {
      throw new UnauthorizedException('Credenciais inválidas.');
    }

    if (usuario.totpAtivo && usuario.totpSecretEncrypted) {
      if (!dto.codigoTotp) {
        return {
          requiresTwoFactor: true,
          message: 'Informe o código de verificação em duas etapas (TOTP).',
        };
      }
      const secret = this.cryptoService.decrypt(usuario.totpSecretEncrypted);
      if (!this.cryptoService.verifyTotp(secret, dto.codigoTotp)) {
        throw new UnauthorizedException('Código 2FA inválido ou expirado.');
      }
    }

    await this.auditoriaService.registrar({
      atorUsuarioId: usuario.id,
      atorPerfil: usuario.perfil,
      ubsId: usuario.ubsId,
      acao: 'LOGIN_SUCESSO',
      entidade: 'Usuario',
      entidadeId: usuario.id,
      cidadaoAlvoId: usuario.perfil === 'CIDADAO' ? usuario.id : null,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return this.emitirTokens(usuario, meta);
  }

  async loginGovBr(dto: GovBrLoginDto, meta: RequestMeta) {
    // Simulação do fluxo OpenID Connect gov.br (ADR-004)
    const cpfDigits = dto.cpf.replace(/\D/g, '');
    const cpfHash = this.cryptoService.hashLookup(cpfDigits);

    let usuario = await this.prisma.usuario.findUnique({ where: { cpfHash } });
    if (!usuario) {
      usuario = await this.prisma.$transaction(async (tx) => {
        const created = await tx.usuario.create({
          data: {
            email: `${cpfDigits}@govbr.cidadao.local`,
            cpfHash,
            cpfEncrypted: this.cryptoService.encrypt(cpfDigits),
            senhaHash: this.cryptoService.hashPassword(
              crypto.randomBytes(24).toString('hex'),
            ),
            nomeCompleto: dto.nomeCompleto.trim(),
            perfil: 'CIDADAO',
            nivelGovBr: dto.nivelGovBr,
          },
        });
        await tx.cidadao.create({
          data: {
            usuarioId: created.id,
            consentimentoLgpdEm: new Date(),
          },
        });
        return created;
      });
    } else if (usuario.nivelGovBr !== dto.nivelGovBr) {
      usuario = await this.prisma.usuario.update({
        where: { id: usuario.id },
        data: { nivelGovBr: dto.nivelGovBr },
      });
    }

    await this.auditoriaService.registrar({
      atorUsuarioId: usuario.id,
      atorPerfil: usuario.perfil,
      acao: 'LOGIN_GOVBR_OIDC',
      entidade: 'Usuario',
      entidadeId: usuario.id,
      cidadaoAlvoId: usuario.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
      detalhes: { nivelGovBr: usuario.nivelGovBr },
    });

    return this.emitirTokens(usuario, meta);
  }

  async refresh(rawRefreshToken: string | undefined, meta: RequestMeta) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token ausente.');
    }

    const tokenHash = this.cryptoService.hashToken(rawRefreshToken);
    const registro = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { usuario: true },
    });

    if (
      !registro ||
      registro.revogadoEm !== null ||
      registro.expiraEm < new Date() ||
      !registro.usuario.ativo
    ) {
      throw new UnauthorizedException('Sessão expirada ou revogada.');
    }

    // Rotação de refresh token
    await this.prisma.refreshToken.update({
      where: { id: registro.id },
      data: { revogadoEm: new Date() },
    });

    return this.emitirTokens(registro.usuario, meta);
  }

  async logout(rawRefreshToken: string | undefined) {
    if (rawRefreshToken) {
      const tokenHash = this.cryptoService.hashToken(rawRefreshToken);
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, revogadoEm: null },
        data: { revogadoEm: new Date() },
      });
    }
    return { message: 'Sessão encerrada com segurança.' };
  }

  async configurar2fa(usuarioId: string) {
    const secret = this.cryptoService.generateTotpSecret();
    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: {
        totpSecretEncrypted: this.cryptoService.encrypt(secret),
        totpAtivo: false,
      },
    });
    return {
      secretHex: secret,
      codigoAtualTeste: this.cryptoService.generateTotpCode(secret),
      instrucao: 'Confirme com POST /identidade/2fa/ativar enviando o código de 6 dígitos.',
    };
  }

  async ativar2fa(usuarioId: string, codigo: string) {
    const user = await this.prisma.usuario.findUnique({ where: { id: usuarioId } });
    if (!user?.totpSecretEncrypted) {
      throw new BadRequestException('Inicie a configuração de 2FA primeiro.');
    }
    const secret = this.cryptoService.decrypt(user.totpSecretEncrypted);
    if (!this.cryptoService.verifyTotp(secret, codigo)) {
      throw new UnauthorizedException('Código TOTP inválido.');
    }
    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: { totpAtivo: true },
    });
    return { totpAtivo: true };
  }

  async me(user: AuthenticatedUser) {
    const dbUser = await this.prisma.usuario.findUnique({
      where: { id: user.sub },
      include: {
        ubs: { select: { id: true, nome: true, cnes: true } },
      },
    });
    if (!dbUser) throw new UnauthorizedException();
    const cpf = this.cryptoService.decrypt(dbUser.cpfEncrypted);
    return {
      id: dbUser.id,
      nomeCompleto: dbUser.nomeCompleto,
      email: dbUser.email,
      cpfMascarado: this.cryptoService.maskCpf(cpf),
      perfil: dbUser.perfil,
      nivelGovBr: dbUser.nivelGovBr,
      totpAtivo: dbUser.totpAtivo,
      ubsId: dbUser.ubsId,
      ubs: dbUser.ubs,
      microareaId: dbUser.microareaId,
    };
  }

  private async emitirTokens(
    usuario: {
      id: string;
      email: string;
      nomeCompleto: string;
      perfil: string;
      nivelGovBr: string;
      ubsId: string | null;
      microareaId: string | null;
      cpfEncrypted: string;
    },
    _meta: RequestMeta,
  ) {
    const payload: AuthenticatedUser = {
      sub: usuario.id,
      email: usuario.email,
      nomeCompleto: usuario.nomeCompleto,
      perfil: usuario.perfil as AuthenticatedUser['perfil'],
      nivelGovBr: usuario.nivelGovBr,
      ubsId: usuario.ubsId,
      microareaId: usuario.microareaId,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret:
        this.configService.get<string>('JWT_ACCESS_SECRET') ??
        'ubs-conecta-dev-access-secret-trocar-em-prod-32bytes',
      expiresIn: '15m',
    });

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const expiraEm = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        usuarioId: usuario.id,
        tokenHash: this.cryptoService.hashToken(rawRefreshToken),
        expiraEm,
      },
    });

    const cpf = this.cryptoService.decrypt(usuario.cpfEncrypted);

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      usuario: {
        id: usuario.id,
        email: usuario.email,
        nomeCompleto: usuario.nomeCompleto,
        cpfMascarado: this.cryptoService.maskCpf(cpf),
        perfil: usuario.perfil,
        nivelGovBr: usuario.nivelGovBr,
        ubsId: usuario.ubsId,
        microareaId: usuario.microareaId,
      },
    };
  }
}
