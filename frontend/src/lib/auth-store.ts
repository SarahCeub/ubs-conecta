import { create } from 'zustand';

export type PerfilUsuario =
  | 'CIDADAO'
  | 'ACS'
  | 'RECEPCAO'
  | 'PROFISSIONAL'
  | 'COORDENACAO'
  | 'GESTOR'
  | 'ADMIN';

export interface UsuarioSessao {
  id: string;
  email: string;
  nomeCompleto: string;
  cpfMascarado: string;
  perfil: PerfilUsuario;
  nivelGovBr: string;
  ubsId?: string | null;
  microareaId?: string | null;
}

interface AuthState {
  accessToken: string | null;
  usuario: UsuarioSessao | null;
  setSessao: (accessToken: string, usuario: UsuarioSessao) => void;
  limparSessao: () => void;
}

// JWT armazenado apenas em memória (Zustand) — nunca em localStorage — para mitigação de XSS
export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  usuario: null,
  setSessao: (accessToken, usuario) => set({ accessToken, usuario }),
  limparSessao: () => set({ accessToken: null, usuario: null }),
}));
