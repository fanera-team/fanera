-- CreateIndex
CREATE INDEX "boards_catalog_idx" ON "core"."boards"("workspace_id", "updated_at" DESC) WHERE (deleted_at IS NULL);
