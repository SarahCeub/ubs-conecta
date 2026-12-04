import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, Home, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { Button, Card, StatusBadge } from '../components/ui/Primitives';

interface FilaSolicitacao {
  id: string;
  protocolo: string;
  tipo: string;
  status: string;
  enderecoInformado: string;
  comprovanteNome: string;
  distanciaGeocodificadaM: number;
  dentroDoTerritorio: boolean;
  alertaCoordenacao: boolean;
  justificativaParecer: string | null;
  cidadao: {
    usuario: {
      nomeCompleto: string;
      email: string;
      nivelGovBr: string;
    };
  };
  ubsDestino?: { id: string; nome: string } | null;
  microareaSugerida?: { id: string; codigo: string; nome: string } | null;
  visitas: Array<{
    id: string;
    status: string;
    dataAgendada: string;
    turno: string;
  }>;
}

export function UbsPanelPage() {
  const qc = useQueryClient();
  const usuario = useAuthStore((s) => s.usuario);
  const [justificativas, setJustificativas] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const filaQuery = useQuery({
    queryKey: ['fila-validacoes'],
    queryFn: () => apiFetch<FilaSolicitacao[]>('/validacoes/fila'),
  });

  const agendaDiaQuery = useQuery({
    queryKey: ['agenda-dia-ubs', usuario?.ubsId],
    enabled: Boolean(usuario?.ubsId),
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          dataHoraInicio: string;
          especialidade: string;
          status: string;
          cidadao: { usuario: { nomeCompleto: string } };
          profissional: { nomeCompleto: string };
        }>
      >(`/agendamento/ubs/${usuario?.ubsId}/dia?data=2026-12-07`),
  });

  const decidirMutation = useMutation({
    mutationFn: ({
      id,
      tipo,
      acao,
    }: {
      id: string;
      tipo: string;
      acao: 'APROVAR' | 'PEDIR_COMPLEMENTO' | 'AGENDAR_VISITA' | 'REPROVAR';
    }) => {
      const justificativa =
        justificativas[id] ||
        (acao === 'APROVAR'
          ? 'Documentação e território conferidos pela equipe da UBS.'
          : acao === 'AGENDAR_VISITA'
            ? 'Necessária confirmação presencial pelo ACS.'
            : 'Favor enviar comprovante atualizado em nome do titular ou declaração.');

      if (acao === 'APROVAR' && tipo === 'TRANSFERENCIA') {
        return apiFetch(`/transferencias/${id}/aprovar`, {
          method: 'PATCH',
          body: JSON.stringify({ justificativa }),
        });
      }

      return apiFetch(`/validacoes/${id}/decisao`, {
        method: 'PATCH',
        body: JSON.stringify({ acao, justificativa, turnoVisita: 'MANHA' }),
      });
    },
    onSuccess: () => {
      setFeedback('Decisão registrada com sucesso e cidadão notificado.');
      void qc.invalidateQueries({ queryKey: ['fila-validacoes'] });
    },
  });

  const registrarVisitaMutation = useMutation({
    mutationFn: (visitaId: string) =>
      apiFetch(`/validacoes/visitas/${visitaId}/registrar`, {
        method: 'PATCH',
        body: JSON.stringify({
          resultadoConfirmado: true,
          observacoes: 'Domicílio visitado pelo ACS e vínculo confirmado.',
          aprovarAutomaticamente: true,
        }),
      }),
    onSuccess: () => {
      setFeedback('Visita domiciliar registrada e vínculo aprovado!');
      void qc.invalidateQueries({ queryKey: ['fila-validacoes'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Painel da UBS — Análise de Vínculos e Visitas
        </h1>
        <p className="text-sm text-slate-600">
          Decisão humana apoiada por pré-análise territorial automática (ADR-003).
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-medium text-emerald-900"
        >
          {feedback}
        </div>
      )}

      <Card>
        <div className="flex items-center gap-2 mb-4">
          <ClipboardCheck className="h-5 w-5 text-sus-700" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">
            Fila de Validação Territorial
          </h2>
        </div>

        <div className="space-y-4">
          {filaQuery.data?.map((sol) => {
            const pendenteAnalise = [
              'ENVIADA',
              'PRE_ANALISE',
              'EM_ANALISE',
              'VISITA_AGENDADA',
            ].includes(sol.status);
            const visitaAberta = sol.visitas.find((v) => v.status === 'AGENDADA');

            return (
              <article
                key={sol.id}
                className="rounded-2xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900">
                      {sol.protocolo}
                    </span>{' '}
                    <span className="text-sm font-semibold text-slate-800">
                      — {sol.cidadao.usuario.nomeCompleto}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      gov.br: {sol.cidadao.usuario.nivelGovBr}
                    </span>
                    <StatusBadge status={sol.status} />
                  </div>
                </div>

                <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-3 bg-slate-50 rounded-xl p-3">
                  <p>
                    <strong>Endereço:</strong> {sol.enderecoInformado}
                  </p>
                  <p>
                    <strong>Território:</strong>{' '}
                    {sol.dentroDoTerritorio
                      ? `Dentro (${sol.microareaSugerida?.nome ?? 'UBS'})`
                      : 'Fora dos polígonos'}
                  </p>
                  <p>
                    <strong>Comprovante:</strong> {sol.comprovanteNome} (dist.{' '}
                    {sol.distanciaGeocodificadaM}m)
                  </p>
                </div>

                {sol.alertaCoordenacao && (
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                    Alerta: ponto fora dos polígonos cadastrados — requer atenção da
                    coordenação.
                  </p>
                )}

                {pendenteAnalise && (
                  <div className="space-y-3 pt-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Parecer / Observação da Equipe
                      <input
                        type="text"
                        placeholder="Justificativa do parecer ou instrução para o cidadão"
                        value={justificativas[sol.id] ?? ''}
                        onChange={(e) =>
                          setJustificativas((prev) => ({
                            ...prev,
                            [sol.id]: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                      />
                    </label>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        onClick={() =>
                          decidirMutation.mutate({
                            id: sol.id,
                            tipo: sol.tipo,
                            acao: 'APROVAR',
                          })
                        }
                      >
                        Aprovar Vínculo
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          decidirMutation.mutate({
                            id: sol.id,
                            tipo: sol.tipo,
                            acao: 'AGENDAR_VISITA',
                          })
                        }
                      >
                        <Home className="h-4 w-4" aria-hidden="true" />
                        Agendar Visita ACS
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          decidirMutation.mutate({
                            id: sol.id,
                            tipo: sol.tipo,
                            acao: 'PEDIR_COMPLEMENTO',
                          })
                        }
                      >
                        Pedir Complemento
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() =>
                          decidirMutation.mutate({
                            id: sol.id,
                            tipo: sol.tipo,
                            acao: 'REPROVAR',
                          })
                        }
                      >
                        Não Aprovar
                      </Button>
                    </div>
                  </div>
                )}

                {visitaAberta && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs">
                    <span className="font-semibold text-indigo-950">
                      Visita agendada para{' '}
                      {new Date(visitaAberta.dataAgendada).toLocaleDateString(
                        'pt-BR',
                      )}{' '}
                      ({visitaAberta.turno})
                    </span>
                    <Button
                      className="min-h-[36px] text-xs"
                      onClick={() => registrarVisitaMutation.mutate(visitaAberta.id)}
                    >
                      Confirmar Visita Realizada (ACS)
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </Card>

      {usuario?.ubsId && (
        <Card>
          <h2 className="text-lg font-bold text-slate-900 mb-3">
            Agenda Consolidada da Unidade (07/12/2026)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-600">
                  <th className="py-2 pr-3">Horário</th>
                  <th className="py-2 pr-3">Paciente</th>
                  <th className="py-2 pr-3">Profissional</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {agendaDiaQuery.data?.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-medium">
                      {item.dataHoraInicio.slice(11, 16)}
                    </td>
                    <td className="py-2 pr-3">
                      {item.cidadao.usuario.nomeCompleto}
                    </td>
                    <td className="py-2 pr-3">
                      {item.profissional.nomeCompleto} ({item.especialidade})
                    </td>
                    <td className="py-2">
                      <StatusBadge status={item.status} />
                    </td>
                  </tr>
                ))}
                {(!agendaDiaQuery.data || agendaDiaQuery.data.length === 0) && (
                  <tr>
                    <td colSpan={4} className="py-3 text-slate-600">
                      Nenhuma consulta marcada para esta data ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
