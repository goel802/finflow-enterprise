-- AlterTable
ALTER TABLE "invitations" ADD COLUMN     "message" VARCHAR(500);

-- CreateTable
CREATE TABLE "invitation_roles" (
    "invitationId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitation_roles_pkey" PRIMARY KEY ("invitationId","roleId")
);

-- CreateIndex
CREATE INDEX "invitation_roles_organizationId_idx" ON "invitation_roles"("organizationId");

-- CreateIndex
CREATE INDEX "invitation_roles_invitationId_idx" ON "invitation_roles"("invitationId");

-- CreateIndex
CREATE INDEX "invitation_roles_roleId_idx" ON "invitation_roles"("roleId");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_id_organizationId_key" ON "invitations"("id", "organizationId");

-- AddForeignKey
ALTER TABLE "invitation_roles" ADD CONSTRAINT "invitation_roles_invitationId_organizationId_fkey" FOREIGN KEY ("invitationId", "organizationId") REFERENCES "invitations"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation_roles" ADD CONSTRAINT "invitation_roles_roleId_organizationId_fkey" FOREIGN KEY ("roleId", "organizationId") REFERENCES "roles"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

