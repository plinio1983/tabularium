CREATE UNIQUE INDEX "WorkspaceAccessProfile_id_workspaceId_key" ON "WorkspaceAccessProfile"("id","workspaceId");
CREATE TABLE "WorkspaceInvitation" (
  "id" SERIAL PRIMARY KEY,
  "workspaceId" INTEGER NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "email" TEXT NOT NULL,
  "accessProfileId" INTEGER NOT NULL,
  "allowedCompanyIds" INTEGER[] NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  FOREIGN KEY ("accessProfileId","workspaceId") REFERENCES "WorkspaceAccessProfile"("id","workspaceId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "WorkspaceInvitation_workspaceId_email_key" ON "WorkspaceInvitation"("workspaceId","email");
CREATE INDEX "WorkspaceInvitation_email_expiresAt_idx" ON "WorkspaceInvitation"("email","expiresAt");
