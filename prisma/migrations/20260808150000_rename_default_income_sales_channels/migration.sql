UPDATE "IncomeSalesChannel"
SET "name" = CASE "code"
    WHEN 'GOODS' THEN 'Retail Shop'
    WHEN 'SERVICES' THEN 'Retail Web'
    WHEN 'B2B' THEN 'Wholesale'
    ELSE "name"
END
WHERE ("code" = 'GOODS' AND "name" = 'Vendita Beni')
   OR ("code" = 'SERVICES' AND "name" = 'Vendita Servizi')
   OR ("code" = 'B2B' AND "name" = 'Vendita B2B');
