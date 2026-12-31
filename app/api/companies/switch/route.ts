import {NextResponse} from 'next/server';
import {getWorkspaceContext} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {pathFromUrl, redirectToPath} from '@/lib/redirect';
import {writeAuditLog} from '@/lib/audit';

export async function POST(request: Request) {
    const current = await getWorkspaceContext('switchCompany');
    if (!current) return NextResponse.json({error: 'Autenticazione richiesta'}, {status: 401});
    const formData = await request.formData();
    const companyId = Number(formData.get('companyId'));
    if (!Number.isInteger(companyId) || companyId <= 0) return NextResponse.json({error: 'Società non valida'}, {status: 400});
    const company = await prisma.company.findFirst({
        where: {id: companyId, workspaceId: current.workspace.id, isActive: true}
    });
    if (!company || !current.companies.some(item => item.id === companyId)) return NextResponse.json({error: 'Società non valida'}, {status: 400});
    const changed=await prisma.authSession.updateMany({
        where: {id: current.session.id,workspaceId:current.workspace.id},
        data: {activeCompanyId: company.id}
    });
    if (!changed.count) return NextResponse.json({error:'Workspace cambiato. Ricarica la pagina.'},{status:409});
    await writeAuditLog({
        workspaceId: current.workspace.id,
        userId: current.user.id,
        action: 'SWITCH',
        entityType: 'Company',
        entityId: company.id,
        metadata: {
            previousCompanyId: current.company.id,
            previousCompanyName: current.company.name,
            companyName: company.name
        },
        request
    });
    const returnTo = pathFromUrl(String(formData.get('returnTo') || '/'), '/');
    if (request.headers.get('accept')?.includes('application/json')) {
        return NextResponse.json({ok: true, activeCompanyId: company.id}, {headers: {'Cache-Control': 'no-store'}});
    }
    return redirectToPath(/^\/(?![\/\\])/.test(returnTo) ? returnTo : '/');
}
