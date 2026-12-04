# UBS Conecta — Sistema de Vínculo, Agendas e Agendamento (SUS)

**Acesse o sistema online:** [https://ubs-conecta-steel.vercel.app/](https://ubs-conecta-steel.vercel.app/)

Na tela de login, use os botões de **Acessos Rápidos de Demonstração** para entrar como paciente, médica, ACS, coordenação ou gestor.

Implementação prática da arquitetura **UBS Conecta**, seguindo as diretrizes das skills de Front End e Back End do projeto:

- **Skills do Projeto**:
  - [Front End Skill](.agents/skills/frontend-ubs-conecta/SKILL.md)
  - [Back End Skill](.agents/skills/backend-ubs-conecta/SKILL.md)

## Arquitetura Implementada

### Backend (`backend/`)
- **NestJS** organizado como **monolito modular**:
  - `identidade`: autenticação CPF/e-mail + senha (scrypt), login `gov.br` OIDC simulado, JWT de curta duração + refresh token rotativo em cookie `HttpOnly`, segundo fator TOTP para funcionários.
  - `cidadao`: perfil, núcleo familiar (dependentes), consulta simulada CADSUS e consentimento LGPD.
  - `territorio`: polígonos GeoJSON de microáreas, detecção espacial *point-in-polygon* e cálculo Haversine de distância.
  - `validacao`: solicitação de vínculo com pré-análise territorial automática, fila da UBS, pedido de complemento, agendamento de visita domiciliar pelo ACS e parecer final.
  - `transferencia`: transferência atômica de UBS encerrando vínculo de origem e liberando consultas futuras.
  - `unidades` & `agenda`: unidades, especialidades, escalas dos profissionais e bloqueios.
  - `agendamento`: consulta de horários livres e reserva protegida por restrição de unicidade (`slot_trava`) e vínculo ativo.
  - `notificacoes`: tabela outbox transacional (`tbl_012_notificacoes_outbox`) com processamento assíncrono.
  - `auditoria`: trilha de auditoria LGPD (`tbl_013_auditoria_logs`) e indicadores gerenciais.
- **Prisma ORM** com migrations versionadas e padrão obrigatório `tbl_NNN_nome` (`tbl_001_usuarios` a `tbl_014_refresh_tokens`).
- **Segurança & Documentação**: Helmet, CORS, rate limiting (`@nestjs/throttler`), `ValidationPipe` estrito, criptografia AES-256-GCM em colunas sensíveis e **Swagger** em `/api/docs`.

### Frontend (`frontend/`)
- **React 18 + TypeScript + Vite + Tailwind CSS** com design **Mobile First** e suporte PWA (`manifest.webmanifest`).
- **Acessibilidade (WCAG 2.1 AA / eMAG)**: `skip-link`, navegação por teclado, indicadores de foco visíveis, rótulos semânticos e entrada alternativa de coordenadas além do mapa Leaflet/OpenStreetMap.
- **Estado & Validação**: TanStack Query (buscas paralelas), Zustand (access token mantido apenas em memória) e React Hook Form + Zod.
- **Performance**: *code splitting* via `React.lazy` e `Suspense` por área.
- **Testes**: Vitest + Testing Library e Playwright E2E.

## Como Executar Localmente

### 1. Backend
```powershell
cd backend
npm.cmd install
npx.cmd prisma migrate dev
npx.cmd ts-node prisma/seed.ts
npm.cmd run start:dev
```
API disponível em `http://localhost:3001/api/v1` e Swagger em `http://localhost:3001/api/docs`.

### 2. Frontend
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
Interface disponível em `http://localhost:5173`.

### 3. Infraestrutura Completa (Opcional com Docker)
O arquivo `docker-compose.yml` na raiz provisiona PostgreSQL 16 + PostGIS, Redis e MinIO para homologação/produção.
