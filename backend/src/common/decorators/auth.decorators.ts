import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';

export type PerfilUsuario =
  | 'CIDADAO'
  | 'ACS'
  | 'RECEPCAO'
  | 'PROFISSIONAL'
  | 'COORDENACAO'
  | 'GESTOR'
  | 'ADMIN';

export const ROLES_KEY = 'roles';
export const IS_PUBLIC_KEY = 'isPublic';

export const Roles = (...roles: PerfilUsuario[]) =>
  SetMetadata(ROLES_KEY, roles);

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export interface AuthenticatedUser {
  sub: string;
  email: string;
  nomeCompleto: string;
  perfil: PerfilUsuario;
  nivelGovBr: string;
  ubsId?: string | null;
  microareaId?: string | null;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
