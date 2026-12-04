import { useQuery } from '@tanstack/react-query';
import { BarChart3, Map, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { TerritoryMap, UbsMapaItem } from '../components/TerritoryMap';
import { Card } from '../components/ui/Primitives';

export function ManagementPage() {
  const usuario = useAuthStore((s) => s.usuario);
  const isStaff = usuario && usuario.perfil !== 'CIDADAO';

  const indicadoresQuery = useQuery({
    queryKey: ['indicadores-gestao'],
    enabled: Boolean(isStaff),
    queryFn: () =>
      apiFetch<{
        totalValidacoes: number;
        pendentesValidacao: number;
        aprovadas: number;
        visitasAgendadas: number;
        totalAgendamentos: number;
        faltas: number;
        taxaFaltasPercent: number;
        vinculosAtivos: number;
      }>('/auditoria/indicadores'),
  });

  const logsQuery = useQuery({
    queryKey: ['auditoria-logs'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          acao: string;
          entidade: string;
          atorPerfil: string;
          criadoEm: string;
          ator?: { nomeCompleto: string } | null;
        }>
      >('/auditoria/logs?limit=25'),
  });

  const unidadesQuery = useQuery({
    queryKey: ['territorio-ubs'],
    queryFn: () => apiFetch<UbsMapaItem[]>('/territorio/ubs'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          {isStaff
            ? 'Territorialização, Indicadores e Auditoria LGPD'
            : 'Transparência e Trilha de Auditoria (LGPD)'}
        </h1>
        <p className="text-sm text-slate-600">
          {isStaff
            ? 'Visão consolidada da cobertura das UBS e registro completo de operações.'
            : 'Consulte quem acessou ou alterou seus dados pessoais no UBS Conecta.'}
        </p>
      </div>

      {isStaff && indicadoresQuery.data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <p className="text-xs font-semibold uppercase text-slate-500">
              Vínculos Ativos
            </p>
            <p className="mt-1 text-2xl font-extrabold text-sus-800">
              {indicadoresQuery.data.vinculosAtivos}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold uppercase text-slate-500">
              Validações Pendentes
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-700">
              {indicadoresQuery.data.pendentesValidacao}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold uppercase text-slate-500">
              Visitas Agendadas
            </p>
            <p className="mt-1 text-2xl font-extrabold text-indigo-700">
              {indicadoresQuery.data.visitasAgendadas}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold uppercase text-slate-500">
              Taxa de Faltas
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {indicadoresQuery.data.taxaFaltasPercent}%
            </p>
          </Card>
        </div>
      )}

      <Card>
        <div className="flex items-center gap-2 mb-3">
          <Map className="h-5 w-5 text-sus-700" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">
            Mapa de Cobertura das Unidades Básicas de Saúde
          </h2>
        </div>
        <TerritoryMap
          latitude={-15.785}
          longitude={-47.89}
          unidades={unidadesQuery.data ?? []}
          heightClass="h-80"
        />
      </Card>

      <Card>
        <div className="flex items-center gap-2 mb-3">
          {isStaff ? (
            <BarChart3 className="h-5 w-5 text-sus-700" aria-hidden="true" />
          ) : (
            <ShieldCheck className="h-5 w-5 text-sus-700" aria-hidden="true" />
          )}
          <h2 className="text-lg font-bold text-slate-900">
            Trilha de Auditoria (LGPD)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-600">
                <th className="py-2 pr-3">Data/Hora</th>
                <th className="py-2 pr-3">Ação</th>
                <th className="py-2 pr-3">Entidade</th>
                <th className="py-2">Ator</th>
              </tr>
            </thead>
            <tbody>
              {logsQuery.data?.map((log) => (
                <tr key={log.id} className="border-b border-slate-100 text-xs">
                  <td className="py-2 pr-3">
                    {new Date(log.criadoEm).toLocaleString('pt-BR')}
                  </td>
                  <td className="py-2 pr-3 font-semibold text-slate-900">
                    {log.acao}
                  </td>
                  <td className="py-2 pr-3">{log.entidade}</td>
                  <td className="py-2">
                    {log.ator?.nomeCompleto ?? 'Sistema'} ({log.atorPerfil})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
