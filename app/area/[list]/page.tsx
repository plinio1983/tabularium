import {getLocale, getTranslations} from 'next-intl/server';
import ReceiptActions from './ReceiptActions';
import {notFound} from 'next/navigation';
import {requireWorkspace} from '@/lib/auth';
import {allows,receiptScope} from '@/lib/access-profile';
import {prisma} from '@/lib/prisma';
import {euro} from '@/lib/money';

const lists = ['expenses','incomes','receipts','recurringExpenses','recurringIncomes','clients','suppliers'] as const;
const limit = 30;
type Row = {creator?:number|null; id:number; label:string; amount?:number; date?:Date|null; active?:boolean};
async function readList(list:typeof lists[number], workspaceId:number, companyId:number, skip:number, authors:ReturnType<typeof receiptScope>):Promise<Row[]> {
  const scope = {workspaceId,companyId};
  const page = {take:limit+1, skip, orderBy:{id:'desc' as const}};
  const fields = {id:true,description:true,amount:true};
  if (list === 'clients' || list === 'suppliers') {
    const query = {...page,where:{workspaceId,systemRole:null},select:{id:true,businessName:true}};
    const people = list === 'clients' ? await prisma.customer.findMany(query) : await prisma.supplier.findMany(query);
    return people.map(row=>({id:row.id,label:row.businessName}));
  }
  if (list === 'expenses') {
    const rows = await prisma.expense.findMany({...page,where:scope,select:{...fields,merchant:true,receivedDate:true}});
    return rows.map(row=>({id:row.id,label:row.description || row.merchant || '',date:row.receivedDate,amount:Number(row.amount)}));
  }
  if (list === 'incomes' || list === 'receipts') {
    const rows = await prisma.income.findMany({...page,where:{...scope,...authors,incomeType:list === 'receipts' ? 'CASH_REGISTER' : {not:'CASH_REGISTER'}},
      select:{...fields,receiptCreatorId:true,creditDate:true,orderDate:true}});
    return rows.map(row=>({id:row.id,creator:row.receiptCreatorId,label:row.description || '',
      date:row.orderDate ?? row.creditDate,amount:Number(row.amount)}));
  }
  const query = {...page,where:scope,select:{...fields,startDate:true,isActive:true}};
  const rules = list === 'recurringExpenses' ? await prisma.recurringExpense.findMany(query) : await prisma.recurringIncome.findMany(query);
  return rules.map(row=>({id:row.id,label:row.description || '',date:row.startDate,active:row.isActive,amount:Number(row.amount)}));
}

export default async function ReadList({params,searchParams}:{params:Promise<{list:string}>;searchParams:Promise<{page?:string}>}) {
  const {workspace,membership,company,user} = await requireWorkspace('/area');
  const raw = (await params).list;
  const list = lists.find(key=>key === raw);
  if (!list || !membership.accessProfileId || !allows(membership,list)) notFound();
  const tr = await getTranslations('settings');
  const locale = await getLocale();
  const fallback = tr(list === 'receipts' ? 'areaReceipt' : list === 'expenses' ? 'areaExpense' : list === 'incomes' ? 'areaIncome' : 'areaRecurring');
  const page = Number((await searchParams).page ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 1000000) notFound();
  const receipts = list==='receipts';
  const authors = receipts ? receiptScope({user,membership},'receipts') : {};
  const readOnly = !receipts || !(allows(membership,'receiptEdit') || allows(membership,'receiptDelete'));
  const rows = await readList(list,workspace.id,company.id,(page-1)*limit,authors);
  return <div className="grid access-area">
    <section className="card">
      <h2>{list==='receipts' ? tr('areaReceipts') : tr(`grant_${list}`)}</h2><p className="muted">{list === 'clients' || list === 'suppliers' ? workspace.name : company.name}{readOnly && ' · ' + tr('readOnly')}</p>
      {!rows.length && <p>{tr('areaEmpty')}</p>}
      {rows.slice(0,limit).map(row=>{
        const amount = row.amount === undefined ? null : euro(row.amount, locale);
        const own=row.creator===user.id;
        const canEdit=receipts && allows(membership,own?'receiptEditOwn':'receiptEditOthers');
        const canDelete=receipts && allows(membership,own?'receiptDeleteOwn':'receiptDeleteOthers');
        const canAct=canEdit || canDelete;
        return <div key={row.id} className={canAct?"settings-entity-item access-receipt":"access-line"}>
        <span>{row.label || fallback}<small>#{row.id}{receipts && (own?' · ' + tr('ownEntry'):row.creator==null?' · ' + tr('unknownAuthor'):' · ' + tr('otherAuthor'))}{row.date && ' · '+row.date.toLocaleDateString(locale,{timeZone:company.timeZone})}
          {row.active !== undefined && (row.active ? ' · ' + tr('ruleActive') : ' · ' + tr('rulePaused'))}</small></span>
        {amount && <strong>{amount}</strong>}
        {canAct && amount && <ReceiptActions id={row.id} amount={amount} canEdit={canEdit} canDelete={canDelete}/>}
      </div>;} )}
      <nav className="actions-row">
        {page>1 && <a className="btn btn-default" href={`?page=${page-1}`}>{tr('areaPrevious')}</a>}
        {rows.length>limit && <a className="btn btn-default" href={`?page=${page+1}`}>{tr('areaNext')}</a>}
      </nav>
    </section>
  </div>;
}
