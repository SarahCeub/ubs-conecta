import { z } from 'zod';

export const loginSchema = z.object({
  identificador: z
    .string()
    .trim()
    .min(3, 'Informe seu e-mail ou CPF cadastrado.'),
  senha: z
    .string()
    .min(6, 'A senha deve ter pelo menos 6 caracteres.'),
  codigoTotp: z.string().optional(),
});

export const cadastroSchema = z.object({
  nomeCompleto: z
    .string()
    .trim()
    .min(3, 'Informe seu nome completo.'),
  cpf: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length === 11, 'CPF deve conter 11 dígitos.'),
  email: z.string().trim().email('E-mail inválido.'),
  telefone: z.string().optional(),
  senha: z
    .string()
    .min(8, 'A senha deve ter no mínimo 8 caracteres.'),
  consentimentoLgpd: z
    .boolean()
    .refine((v) => v === true, 'Você precisa aceitar o aviso de privacidade LGPD.'),
});

export const solicitacaoVinculoSchema = z.object({
  cepInformado: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length === 8, 'CEP deve conter 8 dígitos.'),
  enderecoInformado: z
    .string()
    .trim()
    .min(5, 'Informe o endereço completo com quadra/rua e número.'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  comprovanteNome: z
    .string()
    .trim()
    .min(3, 'Selecione ou informe o comprovante de residência.'),
  tipo: z.enum(['VINCULO_INICIAL', 'TRANSFERENCIA']).default('VINCULO_INICIAL'),
});

export const dependenteSchema = z.object({
  nomeCompleto: z.string().trim().min(3, 'Nome do dependente obrigatório.'),
  dataNascimento: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD.'),
  parentesco: z.string().trim().min(2, 'Informe o parentesco.'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type CadastroFormValues = z.infer<typeof cadastroSchema>;
export type SolicitacaoFormValues = z.infer<typeof solicitacaoVinculoSchema>;
export type DependenteFormValues = z.infer<typeof dependenteSchema>;
