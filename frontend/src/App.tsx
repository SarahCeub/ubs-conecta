import { lazy, Suspense, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Layout, RotaAtiva } from './components/Layout';
import { tentarRestaurarSessao } from './lib/api';
import { useAuthStore } from './lib/auth-store';
import { LoginPage } from './pages/LoginPage';

// Code splitting por área para reduzir bundle inicial (Performance Web)
const CitizenPortalPage = lazy(() =>
  import('./pages/CitizenPortalPage').then((m) => ({
    default: m.CitizenPortalPage,
  })),
);
const AppointmentsPage = lazy(() =>
  import('./pages/AppointmentsPage').then((m) => ({
    default: m.AppointmentsPage,
  })),
);
const UbsPanelPage = lazy(() =>
  import('./pages/UbsPanelPage').then((m) => ({
    default: m.UbsPanelPage,
  })),
);
const MedicoPage = lazy(() =>
  import('./pages/MedicoPage').then((m) => ({
    default: m.MedicoPage,
  })),
);
const ManagementPage = lazy(() =>
  import('./pages/ManagementPage').then((m) => ({
    default: m.ManagementPage,
  })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function AppShell() {
  const usuario = useAuthStore((s) => s.usuario);
  const [carregandoSessao, setCarregandoSessao] = useState(true);
  const [rota, setRota] = useState<RotaAtiva>('cidadao');

  useEffect(() => {
    void tentarRestaurarSessao().finally(() => setCarregandoSessao(false));
  }, []);

  useEffect(() => {
    if (!usuario) return;
    setRota(
      usuario.perfil === 'CIDADAO'
        ? 'cidadao'
        : usuario.perfil === 'PROFISSIONAL'
          ? 'medico'
          : 'ubs',
    );
  }, [usuario?.id, usuario?.perfil]);

  if (carregandoSessao) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-700">
        Carregando UBS Conecta...
      </div>
    );
  }

  if (!usuario) {
    return <LoginPage />;
  }

  return (
    <Layout rota={rota} onMudarRota={setRota}>
      <Suspense
        fallback={
          <div className="py-12 text-center text-sm text-slate-600">
            Carregando módulo...
          </div>
        }
      >
        {rota === 'cidadao' && (
          <CitizenPortalPage
            onIrParaAgendamento={() => setRota('agendamento')}
          />
        )}
        {rota === 'agendamento' && <AppointmentsPage />}
        {rota === 'ubs' && <UbsPanelPage />}
        {rota === 'gestao' && <ManagementPage />}
        {rota === 'medico' && <MedicoPage />}
      </Suspense>
    </Layout>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppShell />
    </QueryClientProvider>
  );
}
