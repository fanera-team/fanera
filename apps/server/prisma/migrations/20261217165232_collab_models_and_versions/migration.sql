-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "collab";

-- CreateEnum
CREATE TYPE "collab"."version_kind" AS ENUM ('auto', 'named', 'pre_restore', 'pre_ai');

-- CreateTable
CREATE TABLE "collab"."board_documents" (
    "board_id" UUID NOT NULL,
    "state" BYTEA NOT NULL,
    "state_vector" BYTEA NOT NULL,
    "last_compacted_at" TIMESTAMPTZ,
    "element_count" INTEGER NOT NULL DEFAULT 0,
    "size_bytes" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_documents_pkey" PRIMARY KEY ("board_id")
);

-- CreateTable
CREATE TABLE "collab"."board_updates" (
    "board_id" UUID NOT NULL,
    "seq" BIGSERIAL NOT NULL,
    "update" BYTEA NOT NULL,
    "update_hash" BYTEA NOT NULL,
    "instance_id" VARCHAR(50) NOT NULL,
    "user_ids" uuid[],
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_updates_pkey" PRIMARY KEY ("board_id","seq")
) PARTITION BY HASH ("board_id");

-- board_updates — «очередь»: строки живут секунды–минуты до компакции.
-- Хеш-партиционирование по board_id (16 частей) — репетиция шардирования.
-- Агрессивный autovacuum задаём на листовых партициях: на партиционированной
-- таблице-родителе Postgres не принимает эти параметры.
CREATE TABLE "collab"."board_updates_p0" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 0)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p1" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 1)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p2" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 2)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p3" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 3)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p4" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 4)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p5" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 5)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p6" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 6)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p7" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 7)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p8" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 8)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p9" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 9)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p10" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 10)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p11" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 11)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p12" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 12)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p13" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 13)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p14" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 14)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );
CREATE TABLE "collab"."board_updates_p15" PARTITION OF "collab"."board_updates"
    FOR VALUES WITH (MODULUS 16, REMAINDER 15)
    WITH (
        autovacuum_vacuum_scale_factor = 0.0,
        autovacuum_vacuum_threshold = 50,
        autovacuum_analyze_scale_factor = 0.0,
        autovacuum_analyze_threshold = 50
    );

-- CreateTable
CREATE TABLE "collab"."board_versions" (
    "id" UUID NOT NULL,
    "board_id" UUID NOT NULL,
    "kind" "collab"."version_kind" NOT NULL,
    "name" VARCHAR(200),
    "snapshot_key" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "element_count" INTEGER NOT NULL,
    "created_by" UUID,
    "restored_from" UUID,
    "restore_request_id" UUID,
    "restore_applied_at" TIMESTAMPTZ,
    "keep_forever" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "board_updates_board_id_update_hash_key" ON "collab"."board_updates"("board_id", "update_hash");

-- CreateIndex
CREATE UNIQUE INDEX "board_versions_restore_request_id_key" ON "collab"."board_versions"("restore_request_id");

-- CreateIndex
CREATE INDEX "board_versions_board_id_created_at_idx" ON "collab"."board_versions"("board_id", "created_at");

-- CreateIndex
CREATE INDEX "board_versions_keep_forever_created_at_idx" ON "collab"."board_versions"("keep_forever", "created_at");

-- AddForeignKey
ALTER TABLE "collab"."board_versions" ADD CONSTRAINT "board_versions_restored_from_fkey" FOREIGN KEY ("restored_from") REFERENCES "collab"."board_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
