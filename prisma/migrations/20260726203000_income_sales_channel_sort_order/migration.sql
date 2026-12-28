ALTER TABLE "IncomeSalesChannel"
ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;

WITH ordered_channels AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY "workspaceId"
      ORDER BY name ASC, id ASC
    ) * 10 AS position
  FROM "IncomeSalesChannel"
)
UPDATE "IncomeSalesChannel" AS channel
SET "sortOrder" = ordered_channels.position
FROM ordered_channels
WHERE channel.id = ordered_channels.id;

CREATE INDEX "IncomeSalesChannel_workspaceId_sortOrder_idx"
ON "IncomeSalesChannel"("workspaceId", "sortOrder");
