import {z} from 'zod';
import {prisma} from '@/lib/prisma';
import {getWorkspaceApiAccess, workspaceOperationalRoles} from '@/lib/auth';
import {sendEmailNow} from '@/lib/email';
import {summarizeProforma} from '@/lib/proforma';
import {proformaPdf} from '@/lib/proforma-pdf';

export const runtime = 'nodejs';
const mail = z.object({
  recipient:z.string().trim().email().max(254),
  subject:z.string().trim().min(1).max(180).regex(/^[^\r\n]+$/),
  message:z.string().trim().min(1).max(5000)
});

async function handle(request:Request, {params}:{params:Promise<{id:string}>}) {
  const access = await getWorkspaceApiAccess(workspaceOperationalRoles);
  if (!access.ok) return Response.json({error:access.error},{status:access.status});
  const {company,workspace} = access.current;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id<1) return new Response(null,{status:400});
  const send = request.method === 'POST';
  if (send && !request.headers.get('content-type')?.startsWith('application/json')) return new Response(null,{status:415});
  const input = send ? mail.safeParse(await request.json().catch(() => null)) : null;
  if (input && !input.success) return Response.json({error:'Controlla destinatario, oggetto e messaggio.'},{status:400});
  const income = await prisma.income.findFirst({
    where:{id,companyId:company.id,workspaceId:workspace.id,proformaNumber:{not:null}},
    include:{company:true,customer:true,creditBank:true}
  });
  if (!income?.proformaNumber || !income.customer || income.customer.workspaceId !== workspace.id)
    return Response.json({error:'Proforma o cliente non disponibile.'},{status:404});
  const summary = summarizeProforma(income.proforma);
  if (!summary || summary.gross !== Math.round(Number(income.amount)*100))
    return Response.json({error:'Verifica le voci e il totale della proforma.'},{status:409});
  const content = await proformaPdf({
    company:income.company, customer:income.customer, number:income.proformaNumber,
    orderDate:income.orderDate ?? income.creditDate, dueDate:income.dueDate,
    iban:income.creditBank.workspaceId === workspace.id ? income.creditBank.iban : null, summary
  });
  const filename = income.proformaNumber+'.pdf';
  if (!input) return new Response(new Uint8Array(content),{headers:{
    'Content-Type':'application/pdf','Cache-Control':'private, no-store',
    'Content-Disposition':`attachment; filename="${filename}"`
  }});
  const {recipient,subject,message} = input.data;
  try {
    await sendEmailNow({recipient,subject,textBody:message,
      htmlBody:'<p>'+message.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\n','<br>')+'</p>',
      attachments:[{filename,content,contentType:'application/pdf'}]});
    return Response.json({sent:true});
  } catch {
    return Response.json({error:'Invio non riuscito. Verifica la configurazione email.'},{status:502});
  }
}

export {handle as GET, handle as POST};
