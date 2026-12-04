import React from 'react';

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    ATIVO: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    APROVADA: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    CONFIRMADA: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    PRESENTE: 'bg-sky-100 text-sky-900 border-sky-300',
    REALIZADA: 'bg-sus-100 text-sus-900 border-sus-600/40',
    EM_ANALISE: 'bg-amber-100 text-amber-900 border-amber-300',
    PRE_ANALISE: 'bg-amber-100 text-amber-900 border-amber-300',
    ENVIADA: 'bg-blue-100 text-blue-900 border-blue-300',
    VISITA_AGENDADA: 'bg-indigo-100 text-indigo-900 border-indigo-300',
    PENDENTE_COMPLEMENTO: 'bg-orange-100 text-orange-900 border-orange-300',
    NAO_APROVADA: 'bg-rose-100 text-rose-900 border-rose-300',
    CANCELADA: 'bg-slate-200 text-slate-800 border-slate-300',
    REMANEJADA: 'bg-slate-200 text-slate-800 border-slate-300',
    FALTA: 'bg-rose-100 text-rose-900 border-rose-300',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status] ?? 'bg-slate-100 text-slate-800 border-slate-300'}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function Card({
  children,
  className = '',
  as: Component = 'section',
}: {
  children: React.ReactNode;
  className?: string;
  as?: 'section' | 'article' | 'div';
}) {
  return (
    <Component
      className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 ${className}`}
    >
      {children}
    </Component>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const variants = {
    primary:
      'bg-sus-700 text-white hover:bg-sus-800 disabled:bg-slate-300 disabled:text-slate-600',
    secondary:
      'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100 disabled:opacity-60',
    danger:
      'bg-rose-700 text-white hover:bg-rose-800 disabled:opacity-60',
    ghost:
      'text-sus-800 hover:bg-sus-50 disabled:opacity-60',
  };

  return (
    <button
      type={type}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
