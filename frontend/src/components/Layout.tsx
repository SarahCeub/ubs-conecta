import React, { useState } from 'react';
import {
  Building2,
  CalendarCheck,
  HeartPulse,
  LogOut,
  Menu,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuthStore } from '../lib/auth-store';
import { apiFetch } from '../lib/api';

export type RotaAtiva =
  | 'cidadao'
  | 'agendamento'
  | 'ubs'
  | 'gestao'
  | 'medico';

interface LayoutProps {
  rota: RotaAtiva;
  onMudarRota: (rota: RotaAtiva) => void;
  children: React.ReactNode;
}

export function Layout({ rota, onMudarRota, children }: LayoutProps) {
  const { usuario, limparSessao } = useAuthStore();
  const [menuAberto, setMenuAberto] = useState(false);

  const isEquipe =
    usuario &&
    ['ACS', 'RECEPCAO', 'PROFISSIONAL', 'COORDENACAO', 'GESTOR', 'ADMIN'].includes(
      usuario.perfil,
    );

  const podeVerGestao =
    usuario &&
    ['COORDENACAO', 'GESTOR', 'ADMIN', 'CIDADAO'].includes(usuario.perfil);

  const rawMenu: Array<{
    id: RotaAtiva;
    label: string;
    icon: React.ReactNode;
    visivel: boolean;
  }> = [
    {
      id: 'medico',
      label: 'Minha Agenda',
      icon: <Stethoscope className="h-4 w-4" aria-hidden="true" />,
      visivel: usuario?.perfil === 'PROFISSIONAL',
    },
    {
      id: 'cidadao',
      label: 'Meu Vínculo',
      icon: <UserCheck className="h-4 w-4" aria-hidden="true" />,
      visivel: usuario?.perfil === 'CIDADAO',
    },
    {
      id: 'agendamento',
      label: 'Consultas',
      icon: <CalendarCheck className="h-4 w-4" aria-hidden="true" />,
      visivel: usuario?.perfil === 'CIDADAO',
    },
    {
      id: 'ubs',
      label: 'Painel da UBS',
      icon: <Building2 className="h-4 w-4" aria-hidden="true" />,
      visivel: Boolean(isEquipe),
    },
    {
      id: 'gestao',
      label: usuario?.perfil === 'CIDADAO' ? 'Privacidade & LGPD' : 'Território & Auditoria',
      icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" />,
      visivel: Boolean(podeVerGestao),
    },
  ];
  const itensMenu = rawMenu.filter((i) => i.visivel);

  async function handleLogout() {
    try {
      await apiFetch('/identidade/logout', { method: 'POST' });
    } finally {
      limparSessao();
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a href="#conteudo-principal" className="skip-link">
        Pular para o conteúdo principal
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sus-700 text-white shadow-sm">
              <HeartPulse className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-base font-bold leading-tight text-sus-900">
                UBS Conecta
              </p>
              <p className="text-xs text-slate-600">
                Atenção Primária SUS • Vínculo & Agendas
              </p>
            </div>
          </div>

          <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-1">
            {itensMenu.map((item) => {
              const ativo = rota === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onMudarRota(item.id)}
                  aria-current={ativo ? 'page' : undefined}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                    ativo
                      ? 'bg-sus-700 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {usuario && (
              <div className="hidden sm:block text-right mr-2">
                <p className="text-xs font-bold text-slate-900">
                  {usuario.nomeCompleto}
                </p>
                <p className="text-[11px] text-slate-600">
                  Perfil: {usuario.perfil} • {usuario.cpfMascarado}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sair do sistema"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sair</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuAberto((v) => !v)}
              aria-expanded={menuAberto}
              aria-label={menuAberto ? 'Fechar menu' : 'Abrir menu'}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-300 md:hidden"
            >
              {menuAberto ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {menuAberto && (
          <nav
            aria-label="Navegação móvel"
            className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-2">
              {itensMenu.map((item) => {
                const ativo = rota === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onMudarRota(item.id);
                      setMenuAberto(false);
                    }}
                    aria-current={ativo ? 'page' : undefined}
                    className={`flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
                      ativo
                        ? 'bg-sus-700 text-white'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main
        id="conteudo-principal"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6"
      >
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-xs text-slate-600">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 sm:flex-row sm:items-center sm:justify-between">
          <p>UBS Conecta • Rede Municipal de Atenção Primária (SUS)</p>
          <p>
            Conformidade LGPD (Lei nº 13.709/2018) • Acessibilidade WCAG 2.1 AA / eMAG
          </p>
        </div>
      </footer>
    </div>
  );
}
