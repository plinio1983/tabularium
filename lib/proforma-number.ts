import type {Prisma} from '@/generated/prisma/client';

export async function nextProformaNumber(tx: Prisma.TransactionClient, companyId: number, year: number) {
  const [counter] = await tx.$queryRaw<{lastNumber: number}[]>`
    INSERT INTO "ProformaCounter" ("companyId", "year", "lastNumber")
    VALUES (${companyId}, ${year}, 1)
    ON CONFLICT ("companyId", "year") DO UPDATE SET "lastNumber" = "ProformaCounter"."lastNumber" + 1
    RETURNING "lastNumber"`;
  return `PF-${year}-${String(counter.lastNumber).padStart(4,'0')}`;
}
