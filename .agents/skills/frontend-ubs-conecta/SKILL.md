---
name: frontend-ubs-conecta
description: >-
  Diretrizes de arquitetura, acessibilidade (WCAG 2.1 AA / eMAG), performance,
  segurança OWASP, testes e design mobile-first para o frontend React do UBS Conecta.
  Use ao criar ou editar telas, componentes, formulários, mapas e testes no frontend.
---

# Skill Front End — UBS Conecta

## Arquitetura & Front-end
- **Stack**: React 18 + TypeScript + Vite + Tailwind CSS + TanStack Query + Zustand + React Hook Form + Zod + Leaflet (OpenStreetMap).
- **Acessibilidade (a11y)**:
  - Seguir padrões **WCAG 2.1 nível AA** e **eMAG**.
  - Garantir navegação completa por teclado (`Tab`, `Shift+Tab`, `Enter`, `Escape` em modais), `skip-link` para conteúdo principal e indicadores de foco visíveis (`focus-visible:ring`).
  - Usar HTML semântico (`<header>`, `<nav>`, `<main>`, `<section>`, `<aside>`), `<label htmlFor>` explícitos, `aria-live="polite"` para feedbacks dinâmicos e contraste mínimo 4.5:1.
- **Performance Web**:
  - Usar `React.lazy` + `Suspense` para code splitting por área (Portal do Cidadão vs Painel da UBS vs Gestão).
  - Evitar cascatas de requisições usando buscas paralelas e cache inteligente no TanStack Query.
  - Otimizar renderização mantendo estado de sessão isolado no Zustand.
- **Testes e Versionamento**:
  - Testes unitários e de componentes com **Vitest** + **Testing Library**.
  - Testes E2E com **Playwright** cobrindo fluxos críticos (login, solicitação de vínculo, agendamento e análise na UBS).
  - Manter código versionado com Git e `.gitignore` adequado.
- **Design de Interface**:
  - Identidade visual acolhedora de saúde pública (SUS / Atenção Primária), legibilidade elevada para cidadãos com pouca familiaridade digital e idosos.
  - **Mobile First**: projetado inicialmente para telas de 360px e conexões lentas, com suporte a PWA (`manifest.webmanifest`).

## Segurança & Boas Práticas
- **OWASP Top 10**: prevenir XSS (nunca usar `dangerouslySetInnerHTML` com entrada de usuário), proteção CSRF via cookies `SameSite` e validações no backend.
- **Proteção de Dados (LGPD)**: mascarar CPF e CNS em listagens, exibir termos claros de finalidade dos dados e permitir visualização dos registros de acesso.
- **Segurança de Aplicação**: validar todos os formulários no cliente com **Zod** (alinhado aos DTOs do backend) e nunca armazenar segredos ou chaves privadas em variáveis `VITE_*`.
- **JWT**: manter `accessToken` apenas em memória (Zustand) e usar `credentials: 'include'` para renovação via refresh token em cookie `HttpOnly`.
