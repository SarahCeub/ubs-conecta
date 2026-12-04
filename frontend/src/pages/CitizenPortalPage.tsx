import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bell, CheckCircle2, MapPin, Plus, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  DependenteFormValues,
  dependenteSchema,
  SolicitacaoFormValues,
  solicitacaoVinculoSchema,
} from '../lib/validators';
import { TerritoryMap, UbsMapaItem } from '../components/TerritoryMap';
import { Button, Card, StatusBadge } from '../components/ui/Primitives';

interface CidadaoPerfil {
  id: string;
  nomeCompleto: string;
  cpfMascarado: string;
  cns: string | null;
  cep: string | null;
  logradouro: string | null;
  vinculoAtivo: {
    id: string;
    ubs: { id: string; nome: string; logradouro: string; bairro: string };
    microarea: {
      id: string;
      codigo: string;
      nome: string;
      acs?: { nomeCompleto: string } | null;
    } | null;
  } | null;
  dependentes: Array<{
    id: string;
    nomeCompleto: string;
    dataNascimento: string;
    parentesco: string;
  }>;
}

interface SolicitacaoItem {
  id: string;
  protocolo: string;
  tipo: string;
  status: string;
  enderecoInformado: string;
  dentroDoTerritorio: boolean;
  motivoPendencia: string | null;
  justificativaParecer: string | null;
  ubsDestino?: { nome: string } | null;
  microareaSugerida?: { nome: string } | null;
  criadoEm: string;
}

interface NotificacaoItem {
  id: string;
  titulo: string;
  mensagem: string;
  criadoEm: string;
}

export function CitizenPortalPage({
  onIrParaAgendamento,
}: {
  onIrParaAgendamento: () => void;
}) {
  const qc = useQueryClient();
  const [feedback, setFeedback] = useState<string | null>(null);

  // Buscas paralelas (elimina cascata de requisições)
  const perfilQuery = useQuery({
    queryKey: ['cidadao-me'],
    queryFn: () => apiFetch<CidadaoPerfil>('/cidadao/me'),
  });

  const solicitacoesQuery = useQuery({
    queryKey: ['minhas-validacoes'],
    queryFn: () => apiFetch<SolicitacaoItem[]>('/validacoes/minhas'),
  });

  const unidadesQuery = useQuery({
    queryKey: ['territorio-ubs'],
    queryFn: () => apiFetch<UbsMapaItem[]>('/territorio/ubs'),
  });

  const notificacoesQuery = useQuery({
    queryKey: ['minhas-notificacoes'],
    queryFn: () => apiFetch<NotificacaoItem[]>('/notificacoes/minhas'),
  });

  const formSolicitacao = useForm<SolicitacaoFormValues>({
    resolver: zodResolver(solicitacaoVinculoSchema),
    defaultValues: {
      cepInformado: '70730510',
      enderecoInformado: 'SQN 104 Bloco A, Apto 204',
      latitude: -15.771,
      longitude: -47.889,
      comprovanteNome: 'conta_agua_nov2026.pdf',
      tipo: 'VINCULO_INICIAL',
    },
  });

  const latAtual = formSolicitacao.watch('latitude');
  const lngAtual = formSolicitacao.watch('longitude');

  const coberturaQuery = useQuery({
    queryKey: ['consultar-territorio', latAtual, lngAtual],
    queryFn: () =>
      apiFetch<{
        coberto: boolean;
        ubs?: { nome: string };
        microarea?: { nome: string; acs?: { nomeCompleto: string } | null };
        alertaCoordenacao?: boolean;
      }>(`/territorio/consultar?lat=${latAtual}&lng=${lngAtual}`),
  });

  const enviarSolicitacaoMutation = useMutation({
    mutationFn: (values: SolicitacaoFormValues) => {
      const endpoint =
        values.tipo === 'TRANSFERENCIA' ? '/transferencias' : '/validacoes';
      return apiFetch<SolicitacaoItem>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          cepInformado: values.cepInformado,
          enderecoInformado: values.enderecoInformado,
          latitude: values.latitude,
          longitude: values.longitude,
          comprovanteNome: values.comprovanteNome,
          comprovanteUrl: `https://storage.local/comprovantes/${encodeURIComponent(values.comprovanteNome)}`,
        }),
      });
    },
    onSuccess: (sol) => {
      setFeedback(`Solicitação ${sol.protocolo} enviada para pré-análise!`);
      void qc.invalidateQueries({ queryKey: ['minhas-validacoes'] });
      void qc.invalidateQueries({ queryKey: ['minhas-notificacoes'] });
    },
  });

  const formDep = useForm<DependenteFormValues>({
    resolver: zodResolver(dependenteSchema),
    defaultValues: { nomeCompleto: '', dataNascimento: '', parentesco: 'FILHO' },
  });

  const addDepMutation = useMutation({
    mutationFn: (values: DependenteFormValues) =>
      apiFetch('/cidadao/dependentes', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      formDep.reset({ nomeCompleto: '', dataNascimento: '', parentesco: 'FILHO' });
      void qc.invalidateQueries({ queryKey: ['cidadao-me'] });
    },
  });

  async function buscarCep() {
    const cep = formSolicitacao.getValues('cepInformado').replace(/\D/g, '');
    if (cep.length !== 8) return;
    const data = await apiFetch<{
      logradouro: string;
      bairro: string;
      latitude: number;
      longitude: number;
    }>(`/territorio/cep/${cep}`);
    formSolicitacao.setValue(
      'enderecoInformado',
      `${data.logradouro} - ${data.bairro}`,
    );
    formSolicitacao.setValue('latitude', data.latitude);
    formSolicitacao.setValue('longitude', data.longitude);
  }

  const perfil = perfilQuery.data;

  return (
    <div className="space-y-6">
      <div aria-live="polite" className="sr-only">
        {feedback}
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Meu Vínculo com o SUS
              </h1>
              <p className="text-sm text-slate-600">
                {perfil?.nomeCompleto} • CPF {perfil?.cpfMascarado}
              </p>
            </div>
            {perfil?.vinculoAtivo ? (
              <StatusBadge status="ATIVO" />
            ) : (
              <StatusBadge status="EM_ANALISE" />
            )}
          </div>

          {perfil?.vinculoAtivo ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-sus-50 p-4">
              <p className="text-sm font-bold text-sus-900">
                Unidade de Referência: {perfil.vinculoAtivo.ubs.nome}
              </p>
              <p className="text-xs text-slate-700 mt-1">
                {perfil.vinculoAtivo.ubs.logradouro} —{' '}
                {perfil.vinculoAtivo.ubs.bairro}
              </p>
              {perfil.vinculoAtivo.microarea && (
                <p className="text-xs text-slate-700 mt-1">
                  {perfil.vinculoAtivo.microarea.nome} • ACS:{' '}
                  {perfil.vinculoAtivo.microarea.acs?.nomeCompleto ?? 'A definir'}
                </p>
              )}
              <div className="mt-4">
                <Button onClick={onIrParaAgendamento}>
                  Agendar Consulta nesta UBS
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              Você ainda não possui vínculo ativo. Preencha o formulário abaixo
              com seu endereço, marque no mapa e envie o comprovante de residência.
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center gap-2 mb-3">
            <Bell className="h-5 w-5 text-sus-700" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">Avisos</h2>
          </div>
          <ul className="space-y-2.5 text-xs">
            {notificacoesQuery.data?.slice(0, 4).map((n) => (
              <li
                key={n.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-2.5"
              >
                <p className="font-bold text-slate-900">{n.titulo}</p>
                <p className="text-slate-700 mt-0.5">{n.mensagem}</p>
              </li>
            ))}
            {(!notificacoesQuery.data || notificacoesQuery.data.length === 0) && (
              <li className="text-slate-600">Nenhuma notificação recente.</li>
            )}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <MapPin className="h-5 w-5 text-sus-700" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Solicitar Vínculo ou Transferência de UBS
            </h2>
          </div>

          <form
            onSubmit={formSolicitacao.handleSubmit((v) =>
              enviarSolicitacaoMutation.mutate(v),
            )}
            className="space-y-4"
            noValidate
          >
            <div>
              <label
                htmlFor="sol-tipo"
                className="mb-1 block text-sm font-semibold text-slate-800"
              >
                Tipo de solicitação
              </label>
              <select
                id="sol-tipo"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                {...formSolicitacao.register('tipo')}
              >
                <option value="VINCULO_INICIAL">Primeiro vínculo à UBS</option>
                <option value="TRANSFERENCIA">
                  Transferência de UBS (mudança de endereço)
                </option>
              </select>
            </div>

            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label
                  htmlFor="sol-cep"
                  className="mb-1 block text-sm font-semibold text-slate-800"
                >
                  CEP
                </label>
                <input
                  id="sol-cep"
                  type="text"
                  inputMode="numeric"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  {...formSolicitacao.register('cepInformado')}
                />
              </div>
              <Button variant="secondary" onClick={buscarCep}>
                Buscar CEP
              </Button>
            </div>

            <div>
              <label
                htmlFor="sol-endereco"
                className="mb-1 block text-sm font-semibold text-slate-800"
              >
                Endereço completo
              </label>
              <input
                id="sol-endereco"
                type="text"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                {...formSolicitacao.register('enderecoInformado')}
              />
              {formSolicitacao.formState.errors.enderecoInformado && (
                <p className="mt-1 text-xs text-rose-700">
                  {formSolicitacao.formState.errors.enderecoInformado.message}
                </p>
              )}
            </div>

            <TerritoryMap
              latitude={latAtual}
              longitude={lngAtual}
              unidades={unidadesQuery.data ?? []}
              onSelectLocation={(lat, lng) => {
                formSolicitacao.setValue('latitude', lat);
                formSolicitacao.setValue('longitude', lng);
              }}
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sol-lat"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Latitude (acessível por teclado)
                </label>
                <input
                  id="sol-lat"
                  type="number"
                  step="0.0001"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  {...formSolicitacao.register('latitude', { valueAsNumber: true })}
                />
              </div>
              <div>
                <label
                  htmlFor="sol-lng"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Longitude
                </label>
                <input
                  id="sol-lng"
                  type="number"
                  step="0.0001"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  {...formSolicitacao.register('longitude', { valueAsNumber: true })}
                />
              </div>
            </div>

            {coberturaQuery.data && (
              <div
                className={`rounded-xl border p-3 text-xs ${
                  coberturaQuery.data.coberto
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-amber-300 bg-amber-50 text-amber-950'
                }`}
              >
                {coberturaQuery.data.coberto ? (
                  <p>
                    <strong>Cobertura identificada:</strong>{' '}
                    {coberturaQuery.data.ubs?.nome} •{' '}
                    {coberturaQuery.data.microarea?.nome}
                  </p>
                ) : (
                  <p>
                    <strong>Ponto fora das microáreas mapeadas:</strong> sua
                    solicitação será encaminhada à coordenação para verificação.
                  </p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="sol-comp"
                className="mb-1 block text-sm font-semibold text-slate-800"
              >
                Comprovante de residência (nome do arquivo / anexo)
              </label>
              <input
                id="sol-comp"
                type="text"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                {...formSolicitacao.register('comprovanteNome')}
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={enviarSolicitacaoMutation.isPending}
            >
              {enviarSolicitacaoMutation.isPending
                ? 'Enviando...'
                : 'Enviar Solicitação para Análise'}
            </Button>
          </form>
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="text-lg font-bold text-slate-900 mb-3">
              Minhas Solicitações
            </h2>
            <div className="space-y-3">
              {solicitacoesQuery.data?.map((s) => (
                <article
                  key={s.id}
                  className="rounded-xl border border-slate-200 p-3.5 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{s.protocolo}</span>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {s.tipo.replace('_', ' ')} • {s.enderecoInformado}
                  </p>
                  {s.ubsDestino && (
                    <p className="mt-1 text-xs text-slate-700">
                      Destino: <strong>{s.ubsDestino.nome}</strong>{' '}
                      {s.microareaSugerida ? `(${s.microareaSugerida.nome})` : ''}
                    </p>
                  )}
                  {s.justificativaParecer && (
                    <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-800">
                      Parecer: {s.justificativaParecer}
                    </p>
                  )}
                  {s.motivoPendencia && (
                    <p className="mt-2 rounded-lg bg-orange-50 p-2 text-xs text-orange-900">
                      Pendência: {s.motivoPendencia}
                    </p>
                  )}
                </article>
              ))}
              {(!solicitacoesQuery.data || solicitacoesQuery.data.length === 0) && (
                <p className="text-sm text-slate-600">
                  Nenhuma solicitação enviada ainda.
                </p>
              )}
            </div>
          </Card>

          <Card>
            <div className="flex items-center gap-2 mb-3">
              <Users className="h-5 w-5 text-sus-700" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900">
                Núcleo Familiar (Dependentes)
              </h2>
            </div>

            <ul className="mb-4 space-y-2 text-sm">
              {perfil?.dependentes.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{d.nomeCompleto}</p>
                    <p className="text-xs text-slate-600">
                      {d.parentesco} • Nasc.: {d.dataNascimento}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <form
              onSubmit={formDep.handleSubmit((v) => addDepMutation.mutate(v))}
              className="grid gap-2 sm:grid-cols-3"
            >
              <input
                aria-label="Nome do dependente"
                placeholder="Nome do dependente"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                {...formDep.register('nomeCompleto')}
              />
              <input
                aria-label="Data de nascimento"
                type="date"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                {...formDep.register('dataNascimento')}
              />
              <Button type="submit" variant="secondary" className="min-h-[38px]">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Incluir
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
