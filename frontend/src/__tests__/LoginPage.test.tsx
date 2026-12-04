import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { LoginPage } from '../pages/LoginPage';

describe('LoginPage — Acessibilidade e Validação', () => {
  it('renderiza campos com labels acessíveis e botão gov.br', () => {
    render(<LoginPage />);

    expect(
      screen.getByRole('heading', { name: /ubs conecta/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /entrar com gov\.br/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/e-mail ou cpf/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/senha/i)).toBeInTheDocument();
  });

  it('valida campos obrigatórios via Zod ao tentar enviar vazio', async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole('button', { name: /^acessar$/i }));

    expect(
      await screen.findByText(/informe seu e-mail ou cpf cadastrado/i),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/a senha deve ter pelo menos 6 caracteres/i),
    ).toBeInTheDocument();
  });

  it('alterna para aba de cadastro e exige consentimento LGPD', async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(
      screen.getByRole('tab', { name: /criar conta cidadão/i }),
    );
    await user.click(
      screen.getByRole('button', { name: /criar conta e entrar/i }),
    );

    expect(
      await screen.findByText(/aceitar o aviso de privacidade lgpd/i),
    ).toBeInTheDocument();
  });
});
