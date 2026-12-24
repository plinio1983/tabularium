import {receiptBulkInput, ReceiptBulkError, receiptOptions, updateReceipts} from '@/lib/receipt-bulk-edit';
import {NextResponse} from 'next/server';
import {getWorkspaceApiAccess, workspaceOperationalRoles} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {pathFromUrl, redirectToPath} from '@/lib/redirect';
import {writeAuditLog} from '@/lib/audit';

function selectedIds(formData: FormData) {
    return Array.from(new Set(formData.getAll('ids')
        .map(value => Number(value))
        .filter(value => Number.isInteger(value) && value > 0)));
}

export async function POST(request: Request) {
    const access = await getWorkspaceApiAccess(workspaceOperationalRoles);
    if (!access.ok) return NextResponse.json({error: access.error}, {status: access.status});
    const current = access.current;
    const formData = await request.formData();
    const returnTo = pathFromUrl(new URL(request.url).searchParams.get('returnTo'), '/incomes?incomeType=receipts');
    if (String(formData.get('bulkAction') ?? '') !== 'delete') return redirectToPath(returnTo);
    const ids = selectedIds(formData);
    if (ids.length) {
        const deleted = await prisma.income.deleteMany({
            where: {
                id: {in: ids},
                workspaceId: current.workspace.id,
                companyId: current.company.id,
                incomeType: 'CASH_REGISTER'
            }
        });
        await writeAuditLog({
            workspaceId: current.workspace.id, userId: current.user.id, action: 'BULK_DELETE',
            entityType: 'CashRegisterReceipt', metadata: {ids, deleted: deleted.count}, request
        });
    }
    return redirectToPath(returnTo);
}

export async function GET() {
    const access = await getWorkspaceApiAccess(workspaceOperationalRoles);
    if (!access.ok) return NextResponse.json({error: access.error}, {status: access.status});
    return NextResponse.json(await receiptOptions(prisma, access.current.workspace.id), {headers: {'Cache-Control': 'no-store'}});
}

export async function PATCH(request: Request) {
    const access = await getWorkspaceApiAccess(workspaceOperationalRoles);
    if (!access.ok) return NextResponse.json({error: access.error}, {status: access.status});
    const parsed = receiptBulkInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({error: 'Selezione o dati non validi.'}, {status: 400});
    const {workspace, company, user} = access.current;
    const {ids, change} = parsed.data;
    try {
        const result = await prisma.$transaction(async tx => {
            const outcome = await updateReceipts(tx, workspace.id, company, parsed.data);
            if (outcome.preview) return outcome;
            await writeAuditLog({workspaceId: workspace.id, userId: user.id, action: 'BULK_UPDATE',
                entityType: 'CashRegisterReceipt', metadata: {ids, field: change.kind, updated: outcome.updated,
                    ...(change.kind === 'tax' && {mode: change.mode, vatRate: change.vatRate ?? 0})}, request}, tx);
            return outcome;
        }, {isolationLevel: 'Serializable', timeout: 30000});
        return NextResponse.json(result);
    } catch (error) {
        if (error instanceof ReceiptBulkError) return NextResponse.json({error: error.message}, {status: 409});
        if (error instanceof Error && 'code' in error && error.code === 'P2034')
            return NextResponse.json({error: 'Modifica simultanea. Aggiorna la lista e riprova.'}, {status: 409});
        throw error;
    }
}
