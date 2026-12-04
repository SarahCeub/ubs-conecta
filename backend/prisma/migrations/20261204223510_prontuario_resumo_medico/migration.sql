-- AlterTable
ALTER TABLE "tbl_002_cidadaos" ADD COLUMN "alergias" TEXT;
ALTER TABLE "tbl_002_cidadaos" ADD COLUMN "condicoes_cronicas" TEXT;
ALTER TABLE "tbl_002_cidadaos" ADD COLUMN "medicamentos_em_uso" TEXT;
ALTER TABLE "tbl_002_cidadaos" ADD COLUMN "observacoes_clinicas" TEXT;
ALTER TABLE "tbl_002_cidadaos" ADD COLUMN "sexo" TEXT;

-- AlterTable
ALTER TABLE "tbl_011_agendamentos" ADD COLUMN "anotacao_atendimento" TEXT;
ALTER TABLE "tbl_011_agendamentos" ADD COLUMN "atendido_em" DATETIME;
