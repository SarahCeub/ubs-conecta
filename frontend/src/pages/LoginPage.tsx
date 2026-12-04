import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { HeartPulse, KeyRound, Shield, UserPlus } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useAuthStore, UsuarioSessao } from '../lib/auth-store';
import {
  CadastroFormValues,
  cadastroSchema,
  LoginFormValues,
  loginSchema,
} from '../lib/validators';
import { Button, Card } from '../components/ui/Primitives';

interface AuthResponse {
  accessToken?: string;
  usuario?: UsuarioSessao;
  requiresTwoFactor?: boolean;
  message?: string;
}

export function LoginPage() {
  const setSessao = useAuthStore((s) => s.setSessao);
  const [modo, setModo] = useState<'login' | 'cadastro'>('login');
  const [erro, setErro] = useState<string | null>(null);
  const [pede2fa, setPede2fa] = useState(false);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identificador: '', senha: '', codigoTotp: '' },
  });

  const cadastroForm = useForm<CadastroFormValues>({
    resolver: zodResolver(cadastroSchema),
    defaultValues: {
      nomeCompleto: '',
      cpf: '',
      email: '',
      telefone: '',
      senha: '',
      consentimentoLgpd: false,
    },
  });

  async function onSubmitLogin(values: LoginFormValues) {
    setErro(null);
    try {
      const res = await apiFetch<AuthResponse>('/identidade/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      if (res.requiresTwoFactor) {
        setPede2fa(true);
        return;
      }
      if (res.accessToken && res.usuario) {
        setSessao(res.accessToken, res.usuario);
      }
    } catch (e) {
      setErro(e instanceof ApiError ? e.message : 'Falha ao autenticar.');
    }
  }

  async function onSubmitCadastro(values: CadastroFormValues) {
    setErro(null);
    try {
      const res = await apiFetch<AuthResponse>('/identidade/cadastro', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      if (res.accessToken && res.usuario) {
        setSessao(res.accessToken, res.usuario);
      }
    } catch (e) {
      setErro(e instanceof ApiError ? e.message : 'Falha ao cadastrar.');
    }
  }

  async function entrarGovBr() {
    setErro(null);
    try {
      const res = await apiFetch<AuthResponse>('/identidade/govbr', {
        method: 'POST',
        body: JSON.stringify({
          cpf: '12345678909',
          nomeCompleto: 'Maria da Silva Souza',
          nivelGovBr: 'PRATA',
        }),
      });
      if (res.accessToken && res.usuario) {
        setSessao(res.accessToken, res.usuario);
      }
    } catch (e) {
      setErro(e instanceof ApiError ? e.message : 'Falha no login gov.br.');
    }
  }

  async function loginDemo(identificador: string, senha: string) {
    loginForm.setValue('identificador', identificador);
    loginForm.setValue('senha', senha);
    await onSubmitLogin({ identificador, senha });
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-sus-50 via-white to-slate-100 px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sus-700 text-white shadow-md">
            <HeartPulse className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-sus-900 sm:text-3xl">
            UBS Conecta
          </h1>
          <p className="mt-1 max-w-xl text-sm text-slate-700">
            Solicite seu vínculo à Unidade Básica de Saúde do seu território,
            acompanhe a validação e agende consultas pelo celular.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-5">
          <Card className="md:col-span-3">
            <div className="mb-5 flex gap-2 border-b border-slate-200 pb-3" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={modo === 'login'}
                onClick={() => {
                  setModo('login');
                  setErro(null);
                }}
                className={`flex-1 rounded-xl py-2.5 text-sm font-semibold ${
                  modo === 'login'
                    ? 'bg-sus-700 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modo === 'cadastro'}
                onClick={() => {
                  setModo('cadastro');
                  setErro(null);
                }}
                className={`flex-1 rounded-xl py-2.5 text-sm font-semibold ${
                  modo === 'cadastro'
                    ? 'bg-sus-700 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                Criar Conta Cidadão
              </button>
            </div>

            {erro && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm font-medium text-rose-900"
              >
                {erro}
              </div>
            )}

            {modo === 'login' ? (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={entrarGovBr}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-civico-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-civico-600"
                >
                  <Shield className="h-4 w-4" aria-hidden="true" />
                  Entrar com gov.br (OIDC Simulado)
                </button>

                <div className="relative py-2 text-center text-xs text-slate-500">
                  <span className="bg-white px-2">ou com e-mail / CPF e senha</span>
                </div>

                <form
                  onSubmit={loginForm.handleSubmit(onSubmitLogin)}
                  className="space-y-4"
                  noValidate
                >
                  <div>
                    <label
                      htmlFor="login-identificador"
                      className="mb-1 block text-sm font-semibold text-slate-800"
                    >
                      E-mail ou CPF
                    </label>
                    <input
                      id="login-identificador"
                      type="text"
                      autoComplete="username"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      placeholder="seu.email@exemplo.com ou CPF"
                      {...loginForm.register('identificador')}
                    />
                    {loginForm.formState.errors.identificador && (
                      <p className="mt-1 text-xs text-rose-700">
                        {loginForm.formState.errors.identificador.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="login-senha"
                      className="mb-1 block text-sm font-semibold text-slate-800"
                    >
                      Senha
                    </label>
                    <input
                      id="login-senha"
                      type="password"
                      autoComplete="current-password"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      {...loginForm.register('senha')}
                    />
                    {loginForm.formState.errors.senha && (
                      <p className="mt-1 text-xs text-rose-700">
                        {loginForm.formState.errors.senha.message}
                      </p>
                    )}
                  </div>

                  {pede2fa && (
                    <div>
                      <label
                        htmlFor="login-totp"
                        className="mb-1 block text-sm font-semibold text-slate-800"
                      >
                        Código 2FA (TOTP)
                      </label>
                      <input
                        id="login-totp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        placeholder="000000"
                        {...loginForm.register('codigoTotp')}
                      />
                    </div>
                  )}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={loginForm.formState.isSubmitting}
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    {loginForm.formState.isSubmitting ? 'Entrando...' : 'Acessar'}
                  </Button>
                </form>
              </div>
            ) : (
              <form
                onSubmit={cadastroForm.handleSubmit(onSubmitCadastro)}
                className="space-y-3"
                noValidate
              >
                <div>
                  <label
                    htmlFor="cad-nome"
                    className="mb-1 block text-sm font-semibold text-slate-800"
                  >
                    Nome completo
                  </label>
                  <input
                    id="cad-nome"
                    type="text"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    {...cadastroForm.register('nomeCompleto')}
                  />
                  {cadastroForm.formState.errors.nomeCompleto && (
                    <p className="mt-1 text-xs text-rose-700">
                      {cadastroForm.formState.errors.nomeCompleto.message}
                    </p>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cad-cpf"
                      className="mb-1 block text-sm font-semibold text-slate-800"
                    >
                      CPF (somente números)
                    </label>
                    <input
                      id="cad-cpf"
                      type="text"
                      inputMode="numeric"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      {...cadastroForm.register('cpf')}
                    />
                    {cadastroForm.formState.errors.cpf && (
                      <p className="mt-1 text-xs text-rose-700">
                        {cadastroForm.formState.errors.cpf.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="cad-tel"
                      className="mb-1 block text-sm font-semibold text-slate-800"
                    >
                      Telefone / WhatsApp
                    </label>
                    <input
                      id="cad-tel"
                      type="tel"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      {...cadastroForm.register('telefone')}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cad-email"
                    className="mb-1 block text-sm font-semibold text-slate-800"
                  >
                    E-mail
                  </label>
                  <input
                    id="cad-email"
                    type="email"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    {...cadastroForm.register('email')}
                  />
                  {cadastroForm.formState.errors.email && (
                    <p className="mt-1 text-xs text-rose-700">
                      {cadastroForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="cad-senha"
                    className="mb-1 block text-sm font-semibold text-slate-800"
                  >
                    Senha (mínimo 8 caracteres)
                  </label>
                  <input
                    id="cad-senha"
                    type="password"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    {...cadastroForm.register('senha')}
                  />
                  {cadastroForm.formState.errors.senha && (
                    <p className="mt-1 text-xs text-rose-700">
                      {cadastroForm.formState.errors.senha.message}
                    </p>
                  )}
                </div>

                <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-slate-400"
                    {...cadastroForm.register('consentimentoLgpd')}
                  />
                  <span>
                    Estou ciente de que meus dados pessoais e de saúde são tratados
                    para execução de políticas públicas do SUS (LGPD art. 11),
                    com trilha de auditoria.
                  </span>
                </label>
                {cadastroForm.formState.errors.consentimentoLgpd && (
                  <p className="text-xs text-rose-700">
                    {cadastroForm.formState.errors.consentimentoLgpd.message}
                  </p>
                )}

                <Button type="submit" className="w-full">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Criar Conta e Entrar
                </Button>
              </form>
            )}
          </Card>

          <Card className="md:col-span-2 bg-sus-50/50">
            <h2 className="text-sm font-bold uppercase tracking-wide text-sus-900">
              Acessos Rápidos de Demonstração
            </h2>
            <p className="mt-1 text-xs text-slate-700">
              Teste os perfis previstos na arquitetura sem digitar credenciais:
            </p>
            <div className="mt-4 space-y-2.5">
              <Button
                variant="secondary"
                className="w-full justify-start text-left"
                onClick={() => loginDemo('maria.cidada@exemplo.com', 'Cidadao@2026')}
              >
                Cidadã (Maria — vinculada à UBS 01)
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-start text-left"
                onClick={() => loginDemo('joao.santos@exemplo.com', 'Cidadao@2026')}
              >
                Cidadão (João — solicitação em análise)
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-start text-left"
                onClick={() =>
                  loginDemo('dra.camila@ubsconecta.gov.br', 'UbsEquipe@2026')
                }
              >
                Médica (Dra. Camila — agenda do dia)
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-start text-left"
                onClick={() =>
                  loginDemo('acs.norte@ubsconecta.gov.br', 'UbsEquipe@2026')
                }
              >
                ACS Microárea 01 (Carlos Eduardo)
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-start text-left"
                onClick={() =>
                  loginDemo('coordenacao.norte@ubsconecta.gov.br', 'UbsEquipe@2026')
                }
              >
                Coordenação UBS 01 (Dra. Helena)
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-start text-left"
                onClick={() =>
                  loginDemo('gestor@saude.gov.br', 'UbsEquipe@2026')
                }
              >
                Gestor Secretaria de Saúde
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
