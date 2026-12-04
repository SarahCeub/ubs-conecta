import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  History,
  Pill,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { Button, Card, StatusBadge } from '../components/ui/Primitives';

interface ConsultaMedico {
  id: string;
  dataHoraInicio: string;
  dataHoraFim: string;
  status: string;
  motivo: string | null;
  anotacaoAtendimento: string | null;
  paciente: {
    nome: string;
    dataNascimento: string | null;
    idade: number | null;
    sexo: string | null;
    ehDependente: boolean;
    parentesco: string | null;
    responsavel: string | null;
    cnsMascarado: string | null;
    telefoneMascarado: string | null;
    endereco: string | null;
    microarea: string | null;
    alergias: string | null;
    condicoesCronicas: string | null;
    medicamentosEmUso: string | null;
    observacoesClinicas: string | null;
  };
  historico: Array<{
    id: string;
    dataHoraInicio: string;
    status: string;
    observacoes: string | null;
    anotacaoAtendimento: string | null;
  }>;
}

interface AgendaMedico {
  data: string;
  hoje: string;
  profissional: {
    nome: string;
    especialidade: string;
    conselho: string;
    ubs: string;
  };
  consultas: ConsultaMedico[];
}

// Horários são gravados como hora local "de parede" em UTC
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
const dataCurta = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
const dataLonga = (dia: string) =>
  new Date(`${dia}T12:00:00.000Z`).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

function deslocarDia(dia: string, dias: number) {
  const d = new Date(`${dia}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const sexoLabel: Record<string, string> = {
  FEMININO: 'Feminino',
  MASCULINO: 'Masculino',
  OUTRO: 'Outro',
};

const statusLabel: Record<string, string> = {
  CONFIRMADA: 'Aguardando',
  PRESENTE: 'Em atendimento',
  REALIZADA: 'Atendida',
  FALTA: 'Faltou',
};

function Campo({ rotulo, valor }: { rotulo: string; valor: string | null }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">
        {rotulo}
      </dt>
      <dd className="mt-0.5 text-sm text-slate-900">{valor || 'Não informado'}</dd>
    </div>
  );
}

export function MedicoPage() {
  const qc = useQueryClient();
  const [dia, setDia] = useState<string | null>(null);
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);
  const [anotacao, setAnotacao] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const agendaQuery = useQuery({
    queryKey: ['agenda-medico', dia],
    queryFn: () =>
      apiFetch<AgendaMedico>(`/medico/agenda${dia ? `?data=${dia}` : ''}`),
  });

  const agenda = agendaQuery.data;
  const diaAtual = dia ?? agenda?.data ?? null;
  const consultas = agenda?.consultas ?? [];
  const selecionada =
    consultas.find((c) => c.id === selecionadaId) ?? consultas[0] ?? null;

  useEffect(() => {
    setAnotacao(selecionada?.anotacaoAtendimento ?? '');
    setFeedback(null);
  }, [selecionada?.id]);

  const registrar = useMutation({
    mutationFn: (vars: { id: string; status: string; anotacaoAtendimento?: string }) =>
      apiFetch(`/medico/consultas/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: vars.status,
          anotacaoAtendimento: vars.anotacaoAtendimento,
        }),
      }),
    onSuccess: (_d, vars) => {
      setFeedback(
        vars.status === 'REALIZADA'
          ? 'Atendimento finalizado e anotação salva.'
          : vars.status === 'FALTA'
            ? 'Falta registrada.'
            : 'Paciente chamado para atendimento.',
      );
      void qc.invalidateQueries({ queryKey: ['agenda-medico'] });
    },
    onError: (e) =>
      setFeedback(e instanceof ApiError ? e.message : 'Não foi possível salvar.'),
  });

  const contagem = {
    total: consultas.length,
    aguardando: consultas.filter((c) => ['CONFIRMADA', 'PRESENTE'].includes(c.status)).length,
    atendidas: consultas.filter((c) => c.status === 'REALIZADA').length,
    faltas: consultas.filter((c) => c.status === 'FALTA').length,
  };

  function mudarDia(novo: string | null) {
    setDia(novo);
    setSelecionadaId(null);
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-sus-700">
            Minha agenda
          </p>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {agenda?.profissional.nome ?? 'Agenda médica'}
          </h1>
          {agenda && (
            <p className="text-sm text-slate-700">
              {agenda.profissional.especialidade} · {agenda.profissional.conselho} ·{' '}
              {agenda.profissional.ubs}
            </p>
          )}
        </div>
        <nav aria-label="Escolher dia" className="flex items-center gap-2">
          <Button
            variant="secondary"
            aria-label="Dia anterior"
            disabled={!diaAtual}
            onClick={() => diaAtual && mudarDia(deslocarDia(diaAtual, -1))}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="secondary"
            disabled={!agenda || diaAtual === agenda.hoje}
            onClick={() => mudarDia(null)}
          >
            Hoje
          </Button>
          <Button
            variant="secondary"
            aria-label="Próximo dia"
            disabled={!diaAtual}
            onClick={() => diaAtual && mudarDia(deslocarDia(diaAtual, 1))}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </nav>
      </header>

      {diaAtual && (
        <p className="flex items-center gap-2 text-sm font-semibold capitalize text-slate-800">
          <CalendarDays className="h-4 w-4 text-sus-700" aria-hidden="true" />
          {dataLonga(diaAtual)}
          {agenda && diaAtual === agenda.hoje && (
            <span className="rounded-full bg-sus-100 px-2 py-0.5 text-xs normal-case text-sus-900">
              hoje
            </span>
          )}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Consultas', contagem.total],
          ['Aguardando', contagem.aguardando],
          ['Atendidas', contagem.atendidas],
          ['Faltas', contagem.faltas],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <dt className="text-xs font-semibold text-slate-600">{rotulo}</dt>
            <dd className="text-2xl font-extrabold tabular-nums text-slate-900">{valor}</dd>
          </div>
        ))}
      </dl>

      {agendaQuery.isLoading && (
        <p className="py-8 text-center text-sm text-slate-600">Carregando agenda...</p>
      )}
      {agendaQuery.isError && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-900">
          {(agendaQuery.error as Error).message}
        </p>
      )}

      {agenda && consultas.length === 0 && (
        <Card>
          <p className="text-center text-sm text-slate-700">
            Nenhuma consulta marcada para este dia.
          </p>
        </Card>
      )}

      {consultas.length > 0 && selecionada && (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card className="lg:col-span-2 !p-3">
            <h2 className="mb-2 px-1 text-sm font-bold text-slate-900">
              Pacientes do dia
            </h2>
            <ul className="space-y-1.5">
              {consultas.map((c) => {
                const ativo = c.id === selecionada.id;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-current={ativo ? 'true' : undefined}
                      onClick={() => setSelecionadaId(c.id)}
                      className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        ativo
                          ? 'border-sus-600 bg-sus-50'
                          : 'border-transparent hover:bg-slate-50'
                      }`}
                    >
                      <span className="w-12 shrink-0 pt-0.5 text-sm font-bold tabular-nums text-sus-800">
                        {hora(c.dataHoraInicio)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">
                          {c.paciente.nome}
                        </span>
                        <span className="block truncate text-xs text-slate-600">
                          {c.paciente.idade !== null ? `${c.paciente.idade} anos · ` : ''}
                          {c.motivo ?? 'Consulta programada'}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-slate-700">
                        {statusLabel[c.status] ?? c.status}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="lg:col-span-3" as="article">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-sus-100 text-sus-800">
                  <UserRound className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {selecionada.paciente.nome}
                  </h2>
                  <p className="text-sm text-slate-700">
                    {[
                      selecionada.paciente.idade !== null
                        ? `${selecionada.paciente.idade} anos`
                        : null,
                      selecionada.paciente.sexo
                        ? sexoLabel[selecionada.paciente.sexo]
                        : null,
                      `${hora(selecionada.dataHoraInicio)}–${hora(selecionada.dataHoraFim)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>
              <StatusBadge status={selecionada.status} />
            </div>

            {selecionada.paciente.ehDependente && (
              <p className="mt-3 rounded-xl bg-civico-50 p-3 text-sm text-civico-700">
                Dependente ({selecionada.paciente.parentesco?.toLowerCase()}) de{' '}
                <strong>{selecionada.paciente.responsavel}</strong>, que acompanha a
                consulta.
              </p>
            )}

            <section className="mt-4 rounded-xl border border-sus-100 bg-sus-50/60 p-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-sus-900">
                <Stethoscope className="h-4 w-4" aria-hidden="true" />
                Motivo da consulta
              </h3>
              <p className="mt-1 text-sm text-slate-900">
                {selecionada.motivo ?? 'Consulta programada'}
              </p>
            </section>

            {selecionada.paciente.alergias && (
              <p
                role="note"
                className="mt-3 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Alergias:</strong> {selecionada.paciente.alergias}
                </span>
              </p>
            )}

            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <Campo rotulo="Condições crônicas" valor={selecionada.paciente.condicoesCronicas} />
              <div>
                <dt className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <Pill className="h-3.5 w-3.5" aria-hidden="true" />
                  Medicamentos em uso
                </dt>
                <dd className="mt-0.5 text-sm text-slate-900">
                  {selecionada.paciente.medicamentosEmUso || 'Não informado'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <Campo
                  rotulo="Observações clínicas"
                  valor={selecionada.paciente.observacoesClinicas}
                />
              </div>
              <Campo rotulo="Cartão SUS (CNS)" valor={selecionada.paciente.cnsMascarado} />
              <Campo rotulo="Telefone" valor={selecionada.paciente.telefoneMascarado} />
              <Campo rotulo="Endereço" valor={selecionada.paciente.endereco} />
              <Campo rotulo="Microárea" valor={selecionada.paciente.microarea} />
            </dl>

            {selecionada.paciente.ehDependente && (
              <p className="mt-3 text-xs text-slate-600">
                O resumo clínico cadastrado pertence ao titular e não é exibido para
                dependentes.
              </p>
            )}

            <section className="mt-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <History className="h-4 w-4" aria-hidden="true" />
                Últimas consultas com você
              </h3>
              {selecionada.historico.length === 0 ? (
                <p className="mt-1 text-sm text-slate-600">Primeira consulta.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {selecionada.historico.map((h) => (
                    <li key={h.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {dataCurta(h.dataHoraInicio)} · {h.observacoes}
                        </span>
                        <StatusBadge status={h.status} />
                      </div>
                      {h.anotacaoAtendimento && (
                        <p className="mt-1 text-slate-700">{h.anotacaoAtendimento}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="mt-5 border-t border-slate-200 pt-4">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                Atendimento
              </h3>
              <label htmlFor="anotacao" className="mt-2 block text-sm font-semibold text-slate-800">
                Anotação da consulta
              </label>
              <textarea
                id="anotacao"
                rows={4}
                value={anotacao}
                onChange={(e) => setAnotacao(e.target.value)}
                disabled={['REALIZADA', 'FALTA'].includes(selecionada.status)}
                placeholder="Queixa, exame físico, conduta e orientações..."
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-sus-600 focus:outline-none focus:ring-2 focus:ring-sus-600/30 disabled:bg-slate-50"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {selecionada.status === 'CONFIRMADA' && (
                  <Button
                    variant="secondary"
                    disabled={registrar.isPending}
                    onClick={() => registrar.mutate({ id: selecionada.id, status: 'PRESENTE' })}
                  >
                    Chamar paciente
                  </Button>
                )}
                {['CONFIRMADA', 'PRESENTE'].includes(selecionada.status) && (
                  <>
                    <Button
                      disabled={registrar.isPending || !anotacao.trim()}
                      onClick={() =>
                        registrar.mutate({
                          id: selecionada.id,
                          status: 'REALIZADA',
                          anotacaoAtendimento: anotacao.trim(),
                        })
                      }
                    >
                      Finalizar atendimento
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={registrar.isPending}
                      onClick={() => registrar.mutate({ id: selecionada.id, status: 'FALTA' })}
                    >
                      Registrar falta
                    </Button>
                  </>
                )}
              </div>
              {feedback && (
                <p role="status" className="mt-2 text-sm font-semibold text-sus-800">
                  {feedback}
                </p>
              )}
            </section>
          </Card>
        </div>
      )}
    </div>
  );
}
