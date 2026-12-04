# UBS Conecta — Sistema de Vínculo, Agendas e Agendamento (SUS)

**Acesse o sistema online:** [https://ubs-conecta-steel.vercel.app/](https://ubs-conecta-steel.vercel.app/)

Na tela de login, use os botões de **Acessos Rápidos de Demonstração** para entrar como paciente, médica, ACS, coordenação ou gestor.

Sistema web para a Atenção Primária do SUS: o cidadão solicita vínculo à Unidade Básica de Saúde (UBS) do seu território, acompanha a validação e agenda consultas pelo celular. A equipe da UBS valida os vínculos, e a médica acompanha a agenda do dia com o resumo clínico de cada paciente.

## Documentação

| Documento | Conteúdo |
|---|---|
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | Arquitetura técnica completa: módulos, banco, segurança/LGPD, frontend, área do médico, testes e limitações |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Como o sistema é publicado na Vercel e como publicar uma nova versão |
| [Swagger da API](https://ubs-conecta-steel.vercel.app/api/docs) | Documentação interativa de todas as rotas |
| [Skill de Front End](.agents/skills/frontend-ubs-conecta/SKILL.md) / [Skill de Back End](.agents/skills/backend-ubs-conecta/SKILL.md) | Diretrizes de desenvolvimento do projeto |

## Tecnologias

| Camada | Stack |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, Zustand, React Hook Form + Zod, Leaflet |
| Backend | Node.js, NestJS 10 (monolito modular), Prisma 5, Swagger |
| Banco | SQLite (demonstração); PostgreSQL 16 + PostGIS previsto no `docker-compose.yml` |
| Segurança | JWT + refresh token em cookie `HttpOnly`, TOTP, scrypt, AES-256-GCM, Helmet, rate limiting |
| Deploy | Vercel (site estático + API como função serverless) |
| Testes | Jest, Supertest, Vitest, Testing Library, Playwright |

## Funcionalidades por perfil

| Perfil | O que faz |
|---|---|
| **Cidadão** | Solicita vínculo ou transferência de UBS com mapa do território, cadastra dependentes, agenda e cancela consultas |
| **Médica / profissional** | Vê a agenda do dia com o resumo clínico de cada paciente (alergias, condições, medicamentos, histórico) e registra presença, falta e anotação do atendimento |
| **ACS** | Agenda e registra visitas domiciliares para confirmar endereços |
| **Coordenação da UBS** | Analisa a fila de pedidos de vínculo, aprova, pede complemento ou recusa |
| **Gestor** | Acompanha a cobertura do território e a trilha de auditoria LGPD |

## Contas de demonstração

Os botões da tela de login já entram com estas contas. Todos os dados são fictícios.

| Perfil | E-mail | Senha |
|---|---|---|
| Cidadã com vínculo ativo | `maria.cidada@exemplo.com` | `Cidadao@2026` |
| Cidadão com pedido em análise | `joao.santos@exemplo.com` | `Cidadao@2026` |
| Médica (Dra. Camila) | `dra.camila@ubsconecta.gov.br` | `UbsEquipe@2026` |
| ACS Microárea 01 | `acs.norte@ubsconecta.gov.br` | `UbsEquipe@2026` |
| Coordenação UBS 01 | `coordenacao.norte@ubsconecta.gov.br` | `UbsEquipe@2026` |
| Gestor da Secretaria | `gestor@saude.gov.br` | `UbsEquipe@2026` |

> No site publicado, o banco é de demonstração: o que for criado ou alterado volta ao estado inicial depois de alguns minutos sem uso. Veja [docs/DEPLOY.md](docs/DEPLOY.md).

## Como executar localmente

Pré-requisito: Node.js 20 ou mais recente. No Windows PowerShell, use `npm.cmd` e `npx.cmd`.

### 1. Backend

```powershell
cd backend
npm.cmd install
Copy-Item ..\.env.example .env
npx.cmd prisma migrate dev
npm.cmd run prisma:seed
npm.cmd run start:dev
```

API em `http://localhost:3001/api/v1` e Swagger em `http://localhost:3001/api/docs`.

O `.env` copiado usa chaves de desenvolvimento; não use essas chaves em produção. Para recriar o banco do zero: `npx.cmd prisma migrate reset`.

### 2. Frontend

Em outro terminal:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Interface em `http://localhost:5173`.

### 3. Testes

```powershell
cd backend
npm.cmd test
npm.cmd run test:e2e
```

```powershell
cd frontend
npm.cmd test
```

### 4. Infraestrutura completa (opcional, com Docker)

O `docker-compose.yml` na raiz provisiona PostgreSQL 16 + PostGIS, Redis e MinIO para homologação ou produção.

## Estrutura do repositório

```
├── api/                 # Função serverless da Vercel (encaminha /api para o NestJS)
├── backend/             # API NestJS + Prisma (schema, migrations, seed, testes)
├── frontend/            # SPA React + Vite (páginas, componentes, testes)
├── docs/                # Arquitetura técnica e deploy
├── scripts/             # Build da Vercel
├── docker-compose.yml   # PostgreSQL + PostGIS, Redis e MinIO
└── vercel.json          # Configuração de publicação
```
