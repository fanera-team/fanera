-- CreateEnum
CREATE TYPE "core"."share_role" AS ENUM ('editor', 'viewer');

-- CreateTable
CREATE TABLE "core"."boards" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "owner_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "boards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."board_members" (
    "board_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "core"."role" NOT NULL,
    "granted_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_members_pkey" PRIMARY KEY ("board_id","user_id")
);

-- CreateTable
CREATE TABLE "core"."board_share_links" (
    "id" UUID NOT NULL,
    "board_id" UUID NOT NULL,
    "token_hash" BYTEA NOT NULL,
    "role" "core"."share_role" NOT NULL,
    "created_by" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ,
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_share_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."board_link_members" (
    "link_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "board_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_link_members_pkey" PRIMARY KEY ("link_id","user_id")
);

-- CreateIndex
CREATE INDEX "board_members_user_id_idx" ON "core"."board_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_share_links_token_hash_key" ON "core"."board_share_links"("token_hash");

-- CreateIndex
CREATE INDEX "board_share_links_board_id_idx" ON "core"."board_share_links"("board_id");

-- CreateIndex
CREATE INDEX "board_link_members_board_id_user_id_idx" ON "core"."board_link_members"("board_id", "user_id");

-- AddForeignKey
ALTER TABLE "core"."boards" ADD CONSTRAINT "boards_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "core"."workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."boards" ADD CONSTRAINT "boards_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "core"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."board_members" ADD CONSTRAINT "board_members_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "core"."boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."board_members" ADD CONSTRAINT "board_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."board_members" ADD CONSTRAINT "board_members_granted_by_fkey" FOREIGN KEY ("granted_by") REFERENCES "core"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."board_share_links" ADD CONSTRAINT "board_share_links_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "core"."boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."board_share_links" ADD CONSTRAINT "board_share_links_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."board_link_members" ADD CONSTRAINT "board_link_members_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "core"."board_share_links"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."board_link_members" ADD CONSTRAINT "board_link_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."board_link_members" ADD CONSTRAINT "board_link_members_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "core"."boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
