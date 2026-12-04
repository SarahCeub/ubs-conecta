-- CreateTable
CREATE TABLE "tbl_001_usuarios" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "cpf_hash" TEXT NOT NULL,
    "cpf_encrypted" TEXT NOT NULL,
    "senha_hash" TEXT NOT NULL,
    "nome_completo" TEXT NOT NULL,
    "perfil" TEXT NOT NULL DEFAULT 'CIDADAO',
    "nivel_gov_br" TEXT NOT NULL DEFAULT 'CONTA_LOCAL',
    "totp_secret_encrypted" TEXT,
    "totp_ativo" BOOLEAN NOT NULL DEFAULT false,
    "ubs_id" TEXT,
    "microarea_id" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" DATETIME NOT NULL,
    CONSTRAINT "tbl_001_usuarios_ubs_id_fkey" FOREIGN KEY ("ubs_id") REFERENCES "tbl_004_ubs" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_002_cidadaos" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "usuario_id" TEXT NOT NULL,
    "cns_encrypted" TEXT,
    "cns_hash" TEXT,
    "telefone_encrypted" TEXT,
    "data_nascimento" TEXT,
    "nome_mae" TEXT,
    "cep" TEXT,
    "logradouro" TEXT,
    "numero" TEXT,
    "complemento" TEXT,
    "bairro" TEXT,
    "cidade" TEXT,
    "uf" TEXT,
    "latitude" REAL,
    "longitude" REAL,
    "consentimento_lgpd_em" DATETIME,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" DATETIME NOT NULL,
    CONSTRAINT "tbl_002_cidadaos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "tbl_001_usuarios" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_003_dependentes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cidadao_responsavel_id" TEXT NOT NULL,
    "nome_completo" TEXT NOT NULL,
    "cpf_encrypted" TEXT,
    "cpf_hash" TEXT,
    "cns_encrypted" TEXT,
    "data_nascimento" TEXT NOT NULL,
    "parentesco" TEXT NOT NULL,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tbl_003_dependentes_cidadao_responsavel_id_fkey" FOREIGN KEY ("cidadao_responsavel_id") REFERENCES "tbl_002_cidadaos" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_004_ubs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cnes" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cep" TEXT NOT NULL,
    "logradouro" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "bairro" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "uf" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "telefone" TEXT NOT NULL,
    "horario_abertura" TEXT NOT NULL,
    "horario_fechamento" TEXT NOT NULL,
    "dias_funcionamento" TEXT NOT NULL,
    "especialidades" TEXT NOT NULL,
    "consultorios" INTEGER NOT NULL DEFAULT 4,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "tbl_005_microareas" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ubs_id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "acs_usuario_id" TEXT,
    "poligono_geojson" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tbl_005_microareas_ubs_id_fkey" FOREIGN KEY ("ubs_id") REFERENCES "tbl_004_ubs" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "tbl_005_microareas_acs_usuario_id_fkey" FOREIGN KEY ("acs_usuario_id") REFERENCES "tbl_001_usuarios" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_006_vinculos" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cidadao_id" TEXT NOT NULL,
    "ubs_id" TEXT NOT NULL,
    "microarea_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ATIVO',
    "motivo_encerramento" TEXT,
    "inicio_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fim_em" DATETIME,
    CONSTRAINT "tbl_006_vinculos_cidadao_id_fkey" FOREIGN KEY ("cidadao_id") REFERENCES "tbl_002_cidadaos" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "tbl_006_vinculos_ubs_id_fkey" FOREIGN KEY ("ubs_id") REFERENCES "tbl_004_ubs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tbl_006_vinculos_microarea_id_fkey" FOREIGN KEY ("microarea_id") REFERENCES "tbl_005_microareas" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_007_solicitacoes_validacao" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "protocolo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'VINCULO_INICIAL',
    "cidadao_id" TEXT NOT NULL,
    "ubs_destino_id" TEXT,
    "microarea_sugerida_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ENVIADA',
    "cep_informado" TEXT NOT NULL,
    "endereco_informado" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "comprovante_nome" TEXT NOT NULL,
    "comprovante_url" TEXT NOT NULL,
    "documento_foto_url" TEXT,
    "distancia_geocodificada_m" REAL NOT NULL DEFAULT 0,
    "dentro_do_territorio" BOOLEAN NOT NULL DEFAULT false,
    "alerta_coordenacao" BOOLEAN NOT NULL DEFAULT false,
    "motivo_pendencia" TEXT,
    "justificativa_parecer" TEXT,
    "analisado_por_id" TEXT,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" DATETIME NOT NULL,
    CONSTRAINT "tbl_007_solicitacoes_validacao_cidadao_id_fkey" FOREIGN KEY ("cidadao_id") REFERENCES "tbl_002_cidadaos" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "tbl_007_solicitacoes_validacao_ubs_destino_id_fkey" FOREIGN KEY ("ubs_destino_id") REFERENCES "tbl_004_ubs" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "tbl_007_solicitacoes_validacao_microarea_sugerida_id_fkey" FOREIGN KEY ("microarea_sugerida_id") REFERENCES "tbl_005_microareas" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_008_visitas_domiciliares" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "solicitacao_id" TEXT NOT NULL,
    "acs_id" TEXT NOT NULL,
    "data_agendada" DATETIME NOT NULL,
    "turno" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AGENDADA',
    "observacoes" TEXT,
    "resultado_confirmado" BOOLEAN,
    "realizada_em" DATETIME,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tbl_008_visitas_domiciliares_solicitacao_id_fkey" FOREIGN KEY ("solicitacao_id") REFERENCES "tbl_007_solicitacoes_validacao" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_009_profissionais" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "usuario_id" TEXT NOT NULL,
    "ubs_id" TEXT NOT NULL,
    "nome_completo" TEXT NOT NULL,
    "conselho" TEXT NOT NULL,
    "registro_conselho" TEXT NOT NULL,
    "especialidade" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tbl_009_profissionais_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "tbl_001_usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tbl_009_profissionais_ubs_id_fkey" FOREIGN KEY ("ubs_id") REFERENCES "tbl_004_ubs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_010_escalas_agenda" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profissional_id" TEXT NOT NULL,
    "ubs_id" TEXT NOT NULL,
    "dia_semana" INTEGER NOT NULL,
    "hora_inicio" TEXT NOT NULL,
    "hora_fim" TEXT NOT NULL,
    "duracao_minutos" INTEGER NOT NULL DEFAULT 30,
    "tipo_atendimento" TEXT NOT NULL DEFAULT 'CONSULTA_PROGRAMADA',
    "bloqueado" BOOLEAN NOT NULL DEFAULT false,
    "motivo_bloqueio" TEXT,
    "data_bloqueio_inicio" DATETIME,
    "data_bloqueio_fim" DATETIME,
    CONSTRAINT "tbl_010_escalas_agenda_profissional_id_fkey" FOREIGN KEY ("profissional_id") REFERENCES "tbl_009_profissionais" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "tbl_010_escalas_agenda_ubs_id_fkey" FOREIGN KEY ("ubs_id") REFERENCES "tbl_004_ubs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_011_agendamentos" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cidadao_id" TEXT NOT NULL,
    "dependente_id" TEXT,
    "ubs_id" TEXT NOT NULL,
    "profissional_id" TEXT NOT NULL,
    "especialidade" TEXT NOT NULL,
    "data_hora_inicio" DATETIME NOT NULL,
    "data_hora_fim" DATETIME NOT NULL,
    "slot_trava" TEXT,
    "tipo_atendimento" TEXT NOT NULL DEFAULT 'CONSULTA_PROGRAMADA',
    "status" TEXT NOT NULL DEFAULT 'CONFIRMADA',
    "observacoes" TEXT,
    "criado_por_id" TEXT NOT NULL,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" DATETIME NOT NULL,
    CONSTRAINT "tbl_011_agendamentos_cidadao_id_fkey" FOREIGN KEY ("cidadao_id") REFERENCES "tbl_002_cidadaos" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "tbl_011_agendamentos_dependente_id_fkey" FOREIGN KEY ("dependente_id") REFERENCES "tbl_003_dependentes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "tbl_011_agendamentos_ubs_id_fkey" FOREIGN KEY ("ubs_id") REFERENCES "tbl_004_ubs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tbl_011_agendamentos_profissional_id_fkey" FOREIGN KEY ("profissional_id") REFERENCES "tbl_009_profissionais" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_012_notificacoes_outbox" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "evento" TEXT NOT NULL,
    "agregado_tipo" TEXT NOT NULL,
    "agregado_id" TEXT NOT NULL,
    "destinatario_usuario_id" TEXT NOT NULL,
    "canal" TEXT NOT NULL DEFAULT 'IN_APP',
    "titulo" TEXT NOT NULL,
    "mensagem" TEXT NOT NULL,
    "payload_json" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDENTE',
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "processada_em" DATETIME,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tbl_012_notificacoes_outbox_destinatario_usuario_id_fkey" FOREIGN KEY ("destinatario_usuario_id") REFERENCES "tbl_001_usuarios" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_013_auditoria_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ator_usuario_id" TEXT,
    "ator_perfil" TEXT NOT NULL,
    "ubs_id" TEXT,
    "acao" TEXT NOT NULL,
    "entidade" TEXT NOT NULL,
    "entidade_id" TEXT NOT NULL,
    "cidadao_alvo_id" TEXT,
    "ip" TEXT,
    "user_agent" TEXT,
    "detalhes_json" TEXT,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tbl_013_auditoria_logs_ator_usuario_id_fkey" FOREIGN KEY ("ator_usuario_id") REFERENCES "tbl_001_usuarios" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tbl_014_refresh_tokens" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "usuario_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expira_em" DATETIME NOT NULL,
    "revogado_em" DATETIME,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tbl_014_refresh_tokens_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "tbl_001_usuarios" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "tbl_001_usuarios_email_key" ON "tbl_001_usuarios"("email");

-- CreateIndex
CREATE UNIQUE INDEX "tbl_001_usuarios_cpf_hash_key" ON "tbl_001_usuarios"("cpf_hash");

-- CreateIndex
CREATE UNIQUE INDEX "tbl_002_cidadaos_usuario_id_key" ON "tbl_002_cidadaos"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "tbl_004_ubs_cnes_key" ON "tbl_004_ubs"("cnes");

-- CreateIndex
CREATE UNIQUE INDEX "tbl_005_microareas_ubs_id_codigo_key" ON "tbl_005_microareas"("ubs_id", "codigo");

-- CreateIndex
CREATE INDEX "tbl_006_vinculos_cidadao_id_status_idx" ON "tbl_006_vinculos"("cidadao_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tbl_007_solicitacoes_validacao_protocolo_key" ON "tbl_007_solicitacoes_validacao"("protocolo");

-- CreateIndex
CREATE INDEX "tbl_007_solicitacoes_validacao_ubs_destino_id_status_idx" ON "tbl_007_solicitacoes_validacao"("ubs_destino_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tbl_009_profissionais_usuario_id_key" ON "tbl_009_profissionais"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "tbl_011_agendamentos_slot_trava_key" ON "tbl_011_agendamentos"("slot_trava");

-- CreateIndex
CREATE INDEX "tbl_011_agendamentos_cidadao_id_status_idx" ON "tbl_011_agendamentos"("cidadao_id", "status");

-- CreateIndex
CREATE INDEX "tbl_011_agendamentos_profissional_id_data_hora_inicio_idx" ON "tbl_011_agendamentos"("profissional_id", "data_hora_inicio");

-- CreateIndex
CREATE INDEX "tbl_012_notificacoes_outbox_status_criado_em_idx" ON "tbl_012_notificacoes_outbox"("status", "criado_em");

-- CreateIndex
CREATE INDEX "tbl_013_auditoria_logs_cidadao_alvo_id_criado_em_idx" ON "tbl_013_auditoria_logs"("cidadao_alvo_id", "criado_em");

-- CreateIndex
CREATE INDEX "tbl_013_auditoria_logs_ubs_id_criado_em_idx" ON "tbl_013_auditoria_logs"("ubs_id", "criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "tbl_014_refresh_tokens_token_hash_key" ON "tbl_014_refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "tbl_014_refresh_tokens_usuario_id_idx" ON "tbl_014_refresh_tokens"("usuario_id");
