INSERT INTO "ExpenseCategory" ("workspaceId", "code", "name", "icon")
SELECT w."id", 'DEFAULT', 'Predefinita', '•'
FROM "Workspace" w
WHERE NOT EXISTS (
    SELECT 1
    FROM "ExpenseCategory" c
    WHERE c."workspaceId" = w."id"
      AND c."code" = 'DEFAULT'
);
