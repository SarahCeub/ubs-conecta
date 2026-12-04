import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Clock, Stethoscope } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { Button, Card, StatusBadge } from '../components/ui/Primitives';

interface SlotLivre {
  profissionalId: string;
  profissionalNome: string;
  especialidade: string;
  conselho: string;
  dataHoraInicio: string;
  dataHoraFim: string;
  tipoAtendimento: string;
  disponivel: boolean;
}

interface AgendamentoItem {
  id: string;
  especialidade: string;
  dataHoraInicio: string;
  status: string;
  ubs: { nome: string; logradouro: string };
  profissional: { nomeCompleto: string; especialidade: string };
  dependente?: { nomeCompleto: string } | null;
}

export function AppointmentsPage() {
  const qc = useQueryClient();
  const [dataBusca, setDataBusca] = useState('2026-12-07');
  const [especialidade, setEspecialidade] = useState('');
  const [dependenteId, setDependenteId] = useState('');
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const perfilQuery = useQuery({
    queryKey: ['cidadao-me'],
    queryFn: () =>
      apiFetch<{
        vinculoAtivo: { ubs: { id: string; nome: string; especialidades: string } } | null;
        dependentes: Array<{ id: string; nomeCompleto: string }>;
      }>('/cidadao/me'),
  });

  const ubsId = perfilQuery.data?.vinculoAtivo?.ubs.id;

  const horariosQuery = useQuery({
    queryKey: ['horarios-livres', ubsId, dataBusca, especialidade],
    enabled: Boolean(ubsId),
    queryFn: () => {
      const params = new URLSearchParams({ data: dataBusca });
      if (especialidade) params.set('especialidade', especialidade);
      return apiFetch<SlotLivre[]>(
        `/agendamento/ubs/${ubsId}/horarios?${params.toString()}`,
      );
    },
  });

  const meusAgendamentosQuery = useQuery({
    queryKey: ['meus-agendamentos'],
    queryFn: () => apiFetch<AgendamentoItem[]>('/agendamento/meus'),
  });

  const agendarMutation = useMutation({
    mutationFn: (slot: SlotLivre) =>
      apiFetch('/agendamento', {
        method: 'POST',
        body: JSON.stringify({
          ubsId,
          profissionalId: slot.profissionalId,
          dataHoraInicio: slot.dataHoraInicio,
          dependenteId: dependenteId || undefined,
        }),
      }),
    onSuccess: () => {
      setErro(null);
      setMensagem('Consulta agendada com sucesso!');
      void qc.invalidateQueries({ queryKey: ['horarios-livres'] });
      void qc.invalidateQueries({ queryKey: ['meus-agendamentos'] });
    },
    onError: (e) => {
      setMensagem(null);
      setErro(e instanceof ApiError ? e.message : 'Erro ao reservar horário.');
    },
  });

  const cancelarMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/agendamento/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CANCELADA' }),
      }),
    onSuccess: () => {
      setMensagem('Consulta cancelada e vaga devolvida à agenda da UBS.');
      void qc.invalidateQueries({ queryKey: ['horarios-livres'] });
      void qc.invalidateQueries({ queryKey: ['meus-agendamentos'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Agendamento de Consultas
          </h1>
          <p className="text-sm text-slate-600">
            Consulte horários livres na sua UBS vinculada e reserve em tempo real.
          </p>
        </div>
      </div>

      {mensagem && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-medium text-emerald-900"
        >
          {mensagem}
        </div>
      )}
      {erro && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm font-medium text-rose-900"
        >
          {erro}
        </div>
      )}

      {!ubsId && !perfilQuery.isLoading ? (
        <Card>
          <p className="text-sm text-amber-900">
            Você ainda não possui vínculo ativo com uma UBS. Assim que sua
            solicitação de vínculo for aprovada, os horários desta unidade serão
            liberados aqui.
          </p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-3 space-y-4">
            <div className="flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-sus-700" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900">
                Horários Disponíveis — {perfilQuery.data?.vinculoAtivo?.ubs.nome}
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="ag-data"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Data da consulta
                </label>
                <input
                  id="ag-data"
                  type="date"
                  value={dataBusca}
                  onChange={(e) => setDataBusca(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="ag-esp"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Especialidade
                </label>
                <select
                  id="ag-esp"
                  value={especialidade}
                  onChange={(e) => setEspecialidade(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Todas</option>
                  <option value="Medicina de Família">Medicina de Família</option>
                  <option value="Enfermagem">Enfermagem</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="ag-dep"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Paciente
                </label>
                <select
                  id="ag-dep"
                  value={dependenteId}
                  onChange={(e) => setDependenteId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Titular (eu mesmo)</option>
                  {perfilQuery.data?.dependentes.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nomeCompleto}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {horariosQuery.data?.map((slot) => {
                const hora = slot.dataHoraInicio.slice(11, 16);
                return (
                  <div
                    key={`${slot.profissionalId}_${slot.dataHoraInicio}`}
                    className={`rounded-xl border p-3.5 ${
                      slot.disponivel
                        ? 'border-slate-200 bg-white'
                        : 'border-slate-200 bg-slate-100 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-sus-900">
                        <Clock className="h-4 w-4" aria-hidden="true" />
                        {hora}
                      </span>
                      <span className="text-xs font-medium text-slate-600">
                        {slot.especialidade}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {slot.profissionalNome}
                    </p>
                    <p className="text-xs text-slate-600">{slot.conselho}</p>
                    <div className="mt-3">
                      <Button
                        className="w-full min-h-[38px]"
                        disabled={!slot.disponivel || agendarMutation.isPending}
                        onClick={() => agendarMutation.mutate(slot)}
                      >
                        {slot.disponivel ? 'Reservar Horário' : 'Indisponível'}
                      </Button>
                    </div>
                  </div>
                );
              })}
              {horariosQuery.data && horariosQuery.data.length === 0 && (
                <p className="text-sm text-slate-600 sm:col-span-2">
                  Sem escalas configuradas para esta data (tente um dia útil,
                  como segunda a sexta).
                </p>
              )}
            </div>
          </Card>

          <Card className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-sus-700" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900">
                Minhas Consultas
              </h2>
            </div>

            <div className="space-y-3">
              {meusAgendamentosQuery.data?.map((ag) => (
                <article
                  key={ag.id}
                  className="rounded-xl border border-slate-200 p-3.5 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {ag.especialidade}
                    </span>
                    <StatusBadge status={ag.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-700">
                    {ag.profissional.nomeCompleto} • {ag.ubs.nome}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-800">
                    {new Date(ag.dataHoraInicio).toLocaleString('pt-BR')}
                  </p>
                  {ag.dependente && (
                    <p className="mt-1 text-xs text-slate-600">
                      Dependente: {ag.dependente.nomeCompleto}
                    </p>
                  )}
                  {ag.status === 'CONFIRMADA' && (
                    <div className="mt-3">
                      <Button
                        variant="secondary"
                        className="w-full min-h-[36px] text-xs"
                        onClick={() => cancelarMutation.mutate(ag.id)}
                      >
                        Cancelar Consulta
                      </Button>
                    </div>
                  )}
                </article>
              ))}
              {(!meusAgendamentosQuery.data ||
                meusAgendamentosQuery.data.length === 0) && (
                <p className="text-sm text-slate-600">
                  Você não possui consultas agendadas.
                </p>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
