import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
} from '../../common/decorators/auth.decorators';
import {
  CadastroCidadaoDto,
  GovBrLoginDto,
  LoginDto,
  ValidarTotpDto,
} from './identidade.dto';
import { IdentidadeService } from './identidade.service';

const REFRESH_COOKIE = 'ubs_refresh_token';

@ApiTags('Identidade e Acesso')
@Controller('identidade')
export class IdentidadeController {
  constructor(private readonly identidadeService: IdentidadeService) {}

  @Public()
  @Post('cadastro')
  @ApiOperation({ summary: 'Cadastro de cidadão com CPF, e-mail, senha e aceite LGPD' })
  @ApiResponse({ status: 201, description: 'Cidadão cadastrado e autenticado.' })
  async cadastrar(
    @Body() dto: CadastroCidadaoDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.identidadeService.cadastrarCidadao(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, usuario: result.usuario };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login por e-mail/CPF e senha (com suporte a 2FA TOTP)' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.identidadeService.login(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    if ('requiresTwoFactor' in result) {
      return result;
    }
    this.setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, usuario: result.usuario };
  }

  @Public()
  @Post('govbr')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Autenticação simulada via OpenID Connect gov.br' })
  async loginGovBr(
    @Body() dto: GovBrLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.identidadeService.loginGovBr(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, usuario: result.usuario };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renova access token via cookie HttpOnly de refresh' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    const result = await this.identidadeService.refresh(rawToken, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, usuario: result.usuario };
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoga refresh token e encerra sessão' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    res.clearCookie(REFRESH_COOKIE, { path: '/' });
    return this.identidadeService.logout(rawToken);
  }

  @ApiBearerAuth()
  @Post('2fa/configurar')
  @ApiOperation({ summary: 'Gera segredo TOTP para segundo fator de funcionários' })
  configurar2fa(@CurrentUser() user: AuthenticatedUser) {
    return this.identidadeService.configurar2fa(user.sub);
  }

  @ApiBearerAuth()
  @Post('2fa/ativar')
  @ApiOperation({ summary: 'Valida código TOTP e ativa segundo fator' })
  ativar2fa(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ValidarTotpDto,
  ) {
    return this.identidadeService.ativar2fa(user.sub, dto.codigo);
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Retorna perfil do usuário autenticado' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.identidadeService.me(user);
  }

  private setRefreshCookie(res: Response, token: string) {
    const isProd = process.env.NODE_ENV === 'production';
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: isProd,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });
  }
}
