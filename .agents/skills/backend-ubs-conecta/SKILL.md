---
name: backend-ubs-conecta
description: >-
  Diretrizes de arquitetura NestJS (monolito modular), Prisma ORM, padrão de tabelas
  tbl_NNN_nome, Swagger, segurança OWASP, JWT, LGPD e testes para o backend do UBS Conecta.
  Use ao criar ou modificar módulos, schemas Prisma, migrations, endpoints ou guards.
---

# Skill Back End — UBS Conecta

## Arquitetura & Back-end
- **Framework**: **NestJS** em estilo **monolito modular**, organizado por módulos de negócio isolados (`identidade`, `cidadao`, `territorio`, `validacao`, `transferencia`, `unidades`, `agenda`, `agendamento`, `notificacoes`, `auditoria`). Comunicação entre módulos via serviços públicos ou eventos outbox — nunca acoplando diretamente repositórios de outro módulo.
- **Web e APIs**:
  - Prefixo versionado `/api/v1`.
  - Uso estrito de métodos HTTP (`GET`, `POST`, `PATCH`, `DELETE`) e status codes semânticos (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `422`).
  - Headers de segurança com `helmet`, cookies `HttpOnly` + `SameSite` para refresh tokens e CORS restrito por ambiente.
- **APIs REST**: Documentação completa via **Swagger / OpenAPI** disponível em `/api/docs`.
- **ORMs e Migrations**: Usar **Prisma ORM** com migrations versionadas (`prisma/migrations`) e seeds reproduzíveis.
- **Padrão de Tabelas**:
  - Todas as tabelas no banco devem seguir obrigatoriamente o prefixo `tbl_<numero>_<nome>` via `@@map("tbl_001_...")`:
    - `tbl_001_usuarios`
    - `tbl_002_cidadaos`
    - `tbl_003_dependentes`
    - `tbl_004_ubs`
    - `tbl_005_microareas`
    - `tbl_006_vinculos`
    - `tbl_007_solicitacoes_validacao`
    - `tbl_008_visitas_domiciliares`
    - `tbl_009_profissionais`
    - `tbl_010_escalas_agenda`
    - `tbl_011_agendamentos`
    - `tbl_012_notificacoes_outbox`
    - `tbl_013_auditoria_logs`
    - `tbl_014_refresh_tokens`

## Segurança & Boas Práticas
- **OWASP Top 10**:
  - Queries parametrizadas via Prisma (prevenção contra SQL Injection).
  - Sanitização e validação global com `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
  - Rate limiting com `@nestjs/throttler` e proteção de cabeçalhos com `helmet`.
- **Proteção de Dados (LGPD)**:
  - Hash de senhas com `scrypt` (ou Argon2) com salt aleatório por usuário e comparação em tempo constante.
  - Criptografia **AES-256-GCM** em nível de coluna para dados sensíveis (`cpf`, `cns`, `telefone`), acompanhada de hash HMAC-SHA256 para busca indexada.
  - Auditoria obrigatória (100%) de acessos e alterações em dados pessoais sensíveis na `tbl_013_auditoria_logs`.
- **Segurança de Aplicação**: gestão de segredos via variáveis de ambiente (`ConfigService`), nunca versionando arquivos `.env` reais.
- **JWT**:
  - Access token de curta duração (15 min) via Bearer header + Refresh token rotativo em cookie `HttpOnly`.
  - Segundo fator (TOTP) suportado para perfis administrativos/equipe da UBS.
  - RBAC com escopo por UBS e microárea validado em Guards e serviços da API.
