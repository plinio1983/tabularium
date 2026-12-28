-- Backfill degli incassi storici creati prima dell'introduzione della scadenza.
-- I record che hanno già una scadenza non vengono modificati.
UPDATE "Income"
SET "dueDate" = "orderDate" + INTERVAL '15 days'
WHERE "dueDate" IS NULL
  AND "orderDate" IS NOT NULL;
