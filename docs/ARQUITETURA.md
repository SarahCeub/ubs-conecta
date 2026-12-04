# Arquitetura técnica — UBS Conecta

Documento técnico do UBS Conecta: como o sistema é organizado, quais tecnologias usa, como protege os dados e quais são as limitações atuais.

- **Sistema online:** <https://ubs-conecta-steel.vercel.app/>
- **Documentação da API (Swagger):** <https://ubs-conecta-steel.vercel.app/api/docs>
- **Publicação na Vercel:** veja [DEPLOY.md](DEPLOY.md)

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Backend — NestJS + Prisma](#2-backend--nestjs--prisma)
3. [Banco de dados](#3-banco-de-dados)
4. [Segurança e LGPD](#4-segurança-e-lgpd)
5. [Frontend — React](#5-frontend--react)
6. [Área do médico](#6-área-do-médico)
7. [Deploy](#7-deploy)
8. [Qualidade e testes](#8-qualidade-e-testes)
9. [Limitações e próximos passos](#9-limitações-e-próximos-passos)

## 1. Visão geral

Aplicação web **full-stack em TypeScript**: uma SPA em React e uma API REST em NestJS, publicadas juntas no mesmo domínio.

```mermaid
flowchart TD
    U["Navegador<br/>React SPA / PWA"] -->|"HTTPS · JSON<br/>JWT no header + cookie HttpOnly"| V["Vercel"]
    V -->|"/ , /assets/*"| S["Arquivos estáticos<br/>frontend/dist"]
    V -->|"/api/*"| F["Função serverless Node.js<br/>NestJS (api/index.js)"]
    F -->|"Prisma ORM"| D[("SQLite de demonstração<br/>/tmp/ubs-conecta-demo.db")]
```

- **Mesma origem:** o site e a API respondem no mesmo domínio. A Vercel reescreve `/api/*` para a função serverless e as demais rotas para o `index.html` da SPA. Com isso não há CORS entre domínios, e o cookie de sessão pode usar `SameSite=Strict`.
- **Monolito modular:** um único backend, dividido em módulos de domínio independentes. É mais simples de operar que microsserviços e permite separar módulos no futuro.

### Estrutura do repositório

| Caminho | Conteúdo |
|---|---|
| `backend/` | API NestJS, schema e migrations do Prisma, seed, testes Jest |
| `frontend/` | SPA React + Vite, testes Vitest e Playwright |
| `api/index.js` | Ponto de entrada da função serverless na Vercel |
| `scripts/vercel-build.sh` | Build usado pela Vercel (banco de demonstração + API + site) |
| `vercel.json` | Rotas, função e comandos de build da Vercel |
| `docker-compose.yml` | PostgreSQL 16 + PostGIS, Redis e MinIO para um ambiente real |
| `.agents/skills/` | Diretrizes de Front End e Back End do projeto |
| `docs/` | Esta documentação |

## 2. Backend — NestJS + Prisma

**Stack:** Node.js, NestJS 10, Prisma 5, class-validator e Swagger (OpenAPI). Rotas com prefixo `/api/v1`; documentação interativa em `/api/docs`.

A configuração comum (Helmet, cookies, CORS, validação, Swagger) fica em `backend/src/app.setup.ts`. Ela é usada tanto pelo servidor local (`main.ts`) quanto pela função serverless (`serverless.ts`).

### Módulos de domínio (`backend/src/modules/`)

| Módulo | Responsabilidade |
|---|---|
| `identidade` | Cadastro, login por e-mail/CPF, gov.br simulado (OIDC), JWT, refresh token, 2FA (TOTP) |
| `cidadao` | Perfil, dependentes, consulta simulada ao CADSUS, consentimento LGPD |
| `territorio` | Microáreas como polígonos GeoJSON, teste *point-in-polygon*, distância Haversine |
| `validacao` | Pedido de vínculo à UBS: pré-análise automática, fila, visita do ACS, parecer |
| `transferencia` | Troca de UBS em transação atômica (encerra o vínculo antigo e libera consultas futuras) |
| `unidades` / `agenda` | UBSs, profissionais, escalas de atendimento e bloqueios |
| `agendamento` | Horários livres e reserva de consulta, com regras de negócio |
| `medico` | Agenda do dia do profissional, resumo clínico e registro do atendimento |
| `notificacoes` | Padrão *Transactional Outbox* para avisos ao cidadão |
| `auditoria` | Trilha de acesso a dados pessoais (LGPD) e indicadores |
| `health` | Verificação de saúde (`/health/live` e `/health/ready`) |

### Regras de negócio importantes

- **Unicidade de horário:** cada consulta grava um campo `slot_trava` (`<profissional>_<horário>`) com restrição `UNIQUE` no banco. Se duas pessoas tentarem o mesmo horário ao mesmo tempo, o banco recusa a segunda reserva (erro Prisma `P2002`), que vira um `409 Conflict`. Isso evita reserva dupla sem bloqueios na aplicação. Ao cancelar, `slot_trava` volta a `null` e o horário fica livre.
- **Vínculo obrigatório:** só agenda consulta quem tem vínculo **ativo** com a UBS, com limite de **3 consultas futuras** por cidadão.
- **Territorialização:** o endereço do cidadão é testado contra os polígonos das microáreas. Isso define se o pedido cai dentro do território e gera alertas para a coordenação.
- **Transferência atômica:** encerrar o vínculo antigo, criar o novo e liberar as consultas futuras acontecem numa única transação.

## 3. Banco de dados

- **Prisma ORM** com *migrations* versionadas em `backend/prisma/migrations/`.
- **Padrão de nomes** `tbl_NNN_nome`, com 14 tabelas:

| Tabela | Conteúdo |
|---|---|
| `tbl_001_usuarios` | Contas de acesso e perfil (RBAC) |
| `tbl_002_cidadaos` | Dados do cidadão e resumo clínico |
| `tbl_003_dependentes` | Núcleo familiar |
| `tbl_004_ubs` | Unidades Básicas de Saúde |
| `tbl_005_microareas` | Polígonos GeoJSON do território |
| `tbl_006_vinculos` | Vínculo cidadão ↔ UBS |
| `tbl_007_solicitacoes_validacao` | Pedidos de vínculo e transferência |
| `tbl_008_visitas_domiciliares` | Visitas do ACS |
| `tbl_009_profissionais` | Médicos, enfermeiros etc. |
| `tbl_010_escalas_agenda` | Escalas semanais de atendimento |
| `tbl_011_agendamentos` | Consultas, status e anotação do atendimento |
| `tbl_012_notificacoes_outbox` | Fila de notificações (outbox) |
| `tbl_013_auditoria_logs` | Trilha de auditoria LGPD |
| `tbl_014_refresh_tokens` | Tokens de renovação de sessão |

- **Motor atual:** SQLite, para rodar sem instalar nada. O `docker-compose.yml` já prevê **PostgreSQL 16 + PostGIS**, Redis e MinIO para um ambiente real.
- **Seed** (`backend/prisma/seed.ts`): 2 UBSs, microáreas, equipe (ACS, coordenação, gestor, médica, enfermeiro), 8 pacientes fictícios com resumo clínico e a agenda da médica de 14 dias atrás até 60 dias à frente.
- **Convenção de horário:** os horários são gravados como hora local de Brasília no campo UTC ("hora de parede"). Exemplo: uma consulta às 08:00 é gravada como `08:00Z`. O "hoje" é calculado no fuso `America/Sao_Paulo`, e o frontend formata horários com `timeZone: 'UTC'`.

## 4. Segurança e LGPD

| Tema | Implementação |
|---|---|
| Senhas | Hash `scrypt` com *salt* aleatório |
| Dados sensíveis (CPF, CNS, telefone) | Criptografia **AES-256-GCM** em coluna |
| Busca por CPF/CNS | Hash **HMAC-SHA256** (o banco não guarda o CPF em texto puro) |
| Access token | JWT de curta duração, guardado **só em memória** (Zustand), nunca no `localStorage` |
| Refresh token | Rotativo, em cookie `HttpOnly`, `Secure`, `SameSite=Strict` |
| 2FA | TOTP para funcionários |
| Autorização | RBAC por perfil com `@Roles()` + `RolesGuard` |
| Cabeçalhos HTTP | `helmet` |
| Abuso | Limite de requisições com `@nestjs/throttler` |
| Entrada | `ValidationPipe` com `whitelist` e `forbidNonWhitelisted` |
| Exibição | CPF, CNS e telefone mascarados nas telas |
| Auditoria | Cada acesso a dados de paciente gera registro em `tbl_013_auditoria_logs` |
| Segredos de produção | Gerados aleatoriamente e guardados como variáveis de ambiente da Vercel, fora do código |

**Perfis:** `CIDADAO`, `ACS`, `RECEPCAO`, `PROFISSIONAL`, `COORDENACAO`, `GESTOR` e `ADMIN`.

> As chaves dos arquivos `.env.example` e as senhas do seed servem só para desenvolvimento e demonstração. Os dados de pacientes do seed são fictícios.

## 5. Frontend — React

**Stack:** React 18, Vite, TypeScript, Tailwind CSS.

| Tema | Implementação |
|---|---|
| Dados do servidor | TanStack Query (cache e atualização após cada ação) |
| Sessão | Zustand (token em memória) + renovação automática no `api.ts` ao receber `401` |
| Formulários | react-hook-form + Zod |
| Mapas | Leaflet + OpenStreetMap |
| Desempenho | *Code splitting* com `React.lazy` por área e *chunks* separados (`vendor`, `maps`) |
| Acessibilidade (WCAG 2.1 AA / eMAG) | Skip-link, foco visível, marcações semânticas, alvos de 44px, coordenadas pelo teclado |
| PWA | `manifest.webmanifest`, layout *mobile-first* |

### Telas por perfil (`frontend/src/pages/`)

| Tela | Perfil | Conteúdo |
|---|---|---|
| `LoginPage` | Todos | Login, cadastro com consentimento LGPD, gov.br simulado, acessos de demonstração |
| `CitizenPortalPage` | Cidadão | Situação do vínculo, pedido/transferência com mapa, dependentes |
| `AppointmentsPage` | Cidadão | Horários livres, reserva e cancelamento |
| `MedicoPage` | Profissional | Agenda do dia, ficha do paciente, registro do atendimento |
| `UbsPanelPage` | Equipe da UBS | Fila de validação, visitas do ACS, agenda da unidade |
| `ManagementPage` | Coordenação / gestão | Cobertura do território e auditoria |

## 6. Área do médico

Módulo `backend/src/modules/medico/` e tela `frontend/src/pages/MedicoPage.tsx`.

| Rota | Descrição |
|---|---|
| `GET /api/v1/medico/agenda?data=AAAA-MM-DD` | Consultas do dia do profissional logado (sem `data`, usa hoje em Brasília) |
| `PATCH /api/v1/medico/consultas/:id` | Registra `PRESENTE`, `REALIZADA` (com anotação) ou `FALTA` |

- Acesso restrito ao perfil `PROFISSIONAL`. O profissional só vê e altera consultas da **própria** agenda.
- Cada consulta traz o resumo do paciente: idade, sexo, alergias, condições crônicas, medicamentos em uso, observações clínicas, CNS e telefone mascarados, endereço, microárea e as 3 últimas consultas com o mesmo profissional.
- Para dependentes, o resumo clínico **não** é exibido, porque os campos clínicos pertencem ao titular.
- **Fluxo de status:** `CONFIRMADA` → `PRESENTE` (paciente chamado) → `REALIZADA` (com anotação obrigatória na tela), ou `FALTA`.
- Visualizar a agenda e registrar atendimento geram registros de auditoria.
- Campos adicionados pela migration `20261204223510_prontuario_resumo_medico`: `sexo`, `alergias`, `condicoes_cronicas`, `medicamentos_em_uso` e `observacoes_clinicas` em `tbl_002_cidadaos`; `anotacao_atendimento` e `atendido_em` em `tbl_011_agendamentos`.

## 7. Deploy

Site e API são publicados juntos na Vercel, num único projeto. Os detalhes (build, banco de demonstração, variáveis de ambiente e como publicar de novo) estão em [DEPLOY.md](DEPLOY.md).

## 8. Qualidade e testes

| Camada | Ferramenta | O que cobre |
|---|---|---|
| Backend — unitários | Jest | Criptografia (`crypto.service.spec.ts`) e territorialização (`territorio.service.spec.ts`) |
| Backend — E2E | Jest + Supertest | Fluxos da API (`test/app.e2e-spec.ts`) |
| Frontend | Vitest + Testing Library | Tela de login (`LoginPage.test.tsx`) |
| Frontend — E2E | Playwright | Configurado em `frontend/e2e/`, ainda não executado contra servidores rodando |

TypeScript em modo `strict` no backend e no frontend.

## 9. Limitações e próximos passos

1. **Banco persistente:** trocar o SQLite por PostgreSQL + PostGIS (por exemplo, Neon na Vercel). Hoje os dados criados no site publicado somem quando a função reinicia.
2. **Integrações reais:** gov.br (OIDC) e CADSUS estão simulados.
3. **Notificações:** o processamento do outbox roda com `setInterval`, o que não é confiável em serverless. O ideal é uma fila (Redis/BullMQ) ou um *cron* da Vercel.
4. **Deploy automático:** ligar a Vercel ao repositório do GitHub para publicar a cada `git push`.
5. **Prontuário:** resumo clínico também para dependentes.
6. **Agenda de demonstração:** gerada até 60 dias após o build; depois disso, é preciso publicar de novo.
