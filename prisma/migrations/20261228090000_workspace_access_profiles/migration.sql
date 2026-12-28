CREATE TABLE "WorkspaceAccessProfile" (
    "id" SERIAL PRIMARY KEY,
    "workspaceId" INTEGER NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "name" TEXT NOT NULL,
    "permissions" TEXT[] NOT NULL
);
CREATE UNIQUE INDEX "WorkspaceAccessProfile_workspaceId_name_key" ON "WorkspaceAccessProfile"("workspaceId", "name");
ALTER TABLE "WorkspaceMember"
    ADD COLUMN "accessProfileId" INTEGER REFERENCES "WorkspaceAccessProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD COLUMN "allowedCompanyIds" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
CREATE INDEX "WorkspaceMember_accessProfileId_idx" ON "WorkspaceMember"("accessProfileId");
