import {getWorkspaceApiAccess} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {writeAuditLog} from '@/lib/audit';
import {yearMonthInTimeZone} from '@/lib/company-time';
import {parseVatReference, reconcileVat, vatCents} from '@/lib/vat-adjustment';
import {fiscalQuarterValues} from '@/lib/vat-reconciliation';
import {z} from 'zod';

const error = (message: string, status = 400) => Response.json({error: message}, {status});
const fields = z.object({
  companyId: z.coerce.number().int().positive(),
  year: z.coerce.number().int().min(2000).max(9999),
  quarter: z.coerce.number().int().min(1).max(4),
  version: z.coerce.number().int().nonnegative(),
  calculated: z.coerce.number().int().safe(),
  settled: z.coerce.number().int().safe(),
  operation: z.enum(['save', 'cancel', 'restore']),
  // Reject credit submissions from older forms instead of treating them as amounts due.
  direction: z.literal('debit').optional(),
  amount: z.string().max(24).optional(),
  notes: z.string().trim().max(2000).optional(),
  remove: z.literal('yes').optional(),
});

export async function GET(request: Request) {
  const auth = await getWorkspaceApiAccess(['OWNER'], 'vatAdjustments');
  if (!auth.ok) return error(auth.error, auth.status);
  const id = Number(new URL(request.url).searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id < 1) return error('Identificativo non valido');
  const file = await prisma.vatAdjustment.findFirst({
    where: {id, workspaceId: auth.current.workspace.id, companyId: auth.current.company.id},
    select: {attachment: true, attachmentName: true},
  });
  if (!file?.attachment || !file.attachmentName) return error('Allegato non disponibile', 404);
  return new Response(new Uint8Array(file.attachment), {headers: {
    'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store',
    'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(file.attachmentName).replaceAll("'", '%27'),
  }});
}

export async function POST(request: Request) {
  const auth = await getWorkspaceApiAccess(['OWNER'], 'vatAdjustments');
  if (!auth.ok) return error(auth.error, auth.status);
  if (request.headers.get('x-vat-form') === '1') return error('Il modulo IVA è cambiato. Ricarica il report prima di procedere.', 409);
  if (request.headers.get('x-vat-form') !== '2') return error('Richiesta non valida', 403);
  const {company, workspace, user} = auth.current;
  const form = await request.formData().catch(() => null);
  const parsed = fields.safeParse(form && Object.fromEntries(form));
  if (!form || !parsed.success) return error('Controlla i dati della rettifica.');
  const {year, quarter, version, calculated, settled, operation, amount, notes, remove} = parsed.data;
  if (company.id !== parsed.data.companyId) return error('Società cambiata. Ricarica il report.', 409);
  const now = yearMonthInTimeZone(company.timeZone);
  if (year * 12 + quarter * 3 > now.year * 12 + now.month) return error('Trimestre non ancora disponibile.');
  const target = parseVatReference(amount ?? '');
  if (operation === 'save' && target === null) return error('Inserisci un importo positivo o zero con al massimo due decimali.');
  const file = form.get('attachment');
  let upload: {attachmentName: string; attachment: Uint8Array<ArrayBuffer>} | undefined;
  if (operation === 'save' && file instanceof File && file.size) {
    if (file.size > 10 * 1024 * 1024 || !/\.pdf$/i.test(file.name) || file.name.length > 255 ||
        await file.slice(0, 5).text() !== '%PDF-') return error('Allega un PDF valido fino a 10 MB.');
    upload = {attachmentName: file.name, attachment: new Uint8Array(await file.arrayBuffer())};
  }
  const scope = {companyId: company.id, workspaceId: workspace.id};
  const key = {...scope, year, quarter};
  const conflict = () => error('I dati sono cambiati. Ricarica il prospetto prima di riprovare.', 409);
  try {
    return await prisma.$transaction(async tx => {
      const current = await tx.vatAdjustment.findUnique({
        where: {workspaceId_companyId_year_quarter: key}, omit: {attachment: true},
      });
      if ((current?.version ?? 0) !== version || (operation !== 'save' && !current) ||
          Boolean(current?.cancelledAt) !== (operation === 'restore')) return conflict();
      const [actual] = await fiscalQuarterValues(tx, scope, [key]);
      if (actual.calculated !== calculated || actual.settled !== settled) return conflict();
      const {reference, adjustment} = reconcileVat(actual.calculated, actual.settled, target ?? 0);
      const data = {
        calculatedVat: actual.calculated / 100, referenceVat: reference / 100,
        adjustmentAmount: adjustment / 100, notes: notes || null,
        ...(upload ?? (remove ? {attachment: null, attachmentName: null} : {})),
      };
      const record = current ? await tx.vatAdjustment.update({
        where: {id: current.id, version},
        data: {version: {increment: 1}, ...(operation === 'save' ? data : {cancelledAt: operation === 'cancel' ? new Date() : null})},
        omit: {attachment: true},
      }) : await tx.vatAdjustment.create({data: {...key, ...data}, omit: {attachment: true}});
      await writeAuditLog({workspaceId: workspace.id, userId: user.id, entityType: 'VatAdjustment', entityId: record.id,
        action: operation === 'save' ? current ? 'UPDATE' : 'CREATE' : operation === 'cancel' ? 'CANCEL' : 'RESTORE',
        metadata: {...key, version: record.version, ...(operation === 'save' ? {settled: actual.settled} : {}),
          calculated: vatCents(Number(record.calculatedVat)),
          reference: vatCents(Number(record.referenceVat)), notes: record.notes ?? '', attachmentName: record.attachmentName},
        request}, tx);
      return Response.json({ok: true});
    }, {isolationLevel: 'Serializable'});
  } catch (e) {
    if (['P2002','P2025','P2034'].includes((e as {code?: string}).code ?? '')) return conflict();
    throw e;
  }
}
