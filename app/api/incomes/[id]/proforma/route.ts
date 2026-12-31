import {exportText} from '@/i18n/exports';
import {resolveLanguage} from '@/i18n/config';
import {z} from 'zod';
import {prisma} from '@/lib/prisma';
import {getWorkspaceApiAccess, workspaceOperationalRoles} from '@/lib/auth';
import {sendEmailNow} from '@/lib/email';
import {summarizeProforma} from '@/lib/proforma';
import {loadReceivingMethods} from '@/lib/load-receiving-methods';
import {paymentToken} from '@/lib/proforma-payment-options';
import {proformaPdf} from '@/lib/proforma-pdf';

export const runtime = 'nodejs';
const selection = z.string().min(1).nullable();
const download = z.object({download:z.literal(true),payment:selection}).strict();
const mail = z.object({
  payment:selection.optional(),
  recipient:z.string().trim().email().max(254),
  subject:z.string().trim().min(1).max(180).regex(/^[^\r\n]+$/),
  message:z.string().trim().min(1).max(5000)
});

async function handle(request:Request, {params}:{params:Promise<{id:string}>}) {
  const access = await getWorkspaceApiAccess(workspaceOperationalRoles);
  if (!access.ok) return Response.json({error:access.error},{status:access.status});
  const {company,workspace} = access.current;
  const language = resolveLanguage(access.current.user?.language);
  const t = exportText(language);
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id<1) return new Response(null,{status:400});
  const post = request.method === 'POST';
  if (post && !request.headers.get('content-type')?.startsWith('application/json')) return new Response(null,{status:415});
  const input = post ? z.union([download,mail.strict()]).safeParse(await request.json().catch(() => null)) : null;
  if (input && !input.success) return Response.json({error:t('Controlla destinatario, oggetto e messaggio.')},{status:400});
  const income = await prisma.income.findFirst({
    where:{id,companyId:company.id,workspaceId:workspace.id,proformaNumber:{not:null}},
    include:{company:true,customer:true,creditBank:true}
  });
  if (!income?.proformaNumber || !income.customer || income.customer.workspaceId !== workspace.id)
    return Response.json({error:t('Proforma o cliente non disponibile.')},{status:404});
  const summary = summarizeProforma(income.proforma);
  if (!summary || summary.gross !== Math.round(Number(income.amount)*100))
    return Response.json({error:t('Verifica le voci e il totale della proforma.')},{status:409});
  const iban = income.creditBank.workspaceId === workspace.id ? income.creditBank.iban : null;
  const payment = input?.data.payment;
  if (payment === null) {
    summary.data.payments = [];
  } else if (payment !== undefined && !(summary.data.payments === undefined && iban && payment === paymentToken(iban))) {
    const saved = summary.data.payments?.find(item => paymentToken(item) === payment);
    const chosen = saved ?? (await loadReceivingMethods(company.id,workspace.id)).find(item => paymentToken(item) === payment);
    if (!chosen) return Response.json({error:t('Metodo di pagamento non disponibile. Ricarica la pagina.')},{status:409});
    summary.data.payments = [chosen];
  }
  const content = await proformaPdf({
    company:income.company, customer:income.customer, number:income.proformaNumber,
    orderDate:income.orderDate ?? income.creditDate, dueDate:income.dueDate,
    iban, summary
  }, language);
  const filename = income.proformaNumber+'.pdf';
  if (!input || 'download' in input.data) return new Response(new Uint8Array(content),{headers:{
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
    return Response.json({error:t('Invio non riuscito. Verifica la configurazione email.')},{status:502});
  }
}

export {handle as GET, handle as POST};
