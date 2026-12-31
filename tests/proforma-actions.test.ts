import * as exportMessages from '../i18n/exports';
import * as config from '../i18n/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {z} from 'zod';
import * as proforma from '../lib/proforma';
import * as choices from '../lib/proforma-payment-options';
import type {ReceivingMethod} from '../lib/company-receiving-methods';
import * as pdf from '../lib/proforma-pdf';

function route(current:ReceivingMethod[] = [],saved?:ReceivingMethod[]) {
  const rendered: Array<ReceivingMethod[] | undefined> = [];
  const party = {name:'Prova',businessName:'Cliente',workspaceId:1};
  const record = {company:party,creditBank:party,customer:party,amount:12.20,orderDate:new Date('2026-12-20'),
    proformaNumber:'PF-2026-0001',proforma:{included:false,payments:saved,lines:[{...proforma.newLine(),description:'Prodotto',price:'10'}]}};
  const messages: Array<{recipient:string;htmlBody:string;attachments:{filename:string;content:Buffer}[]}> = [];
  const dependencies:Record<string,unknown> = {
    '@/i18n/config': config, '@/i18n/exports': exportMessages, zod:{z}, '@/lib/proforma':proforma, '@/lib/proforma-pdf':{proformaPdf:(input:Parameters<typeof pdf.proformaPdf>[0]) => {
      rendered.push(input.summary.data.payments);
      return pdf.proformaPdf(input);
    }},
    '@/lib/proforma-payment-options':choices,
    '@/lib/load-receiving-methods':{loadReceivingMethods:async (company:number,workspace:number) => {
      assert.equal(company,2); assert.equal(workspace,1); return current;
    }},
    '@/lib/auth':{getWorkspaceApiAccess:async () => ({ok:true,current:{workspace:{id:1},company:{id:2}}})},
    '@/lib/prisma':{prisma:{income:{findFirst:async ({where}: {where:Record<string,number>}) =>
      where.workspaceId===1 && where.companyId===2 && where.id===3 ? record : null}}},
    '@/lib/email':{sendEmailNow:async (message:typeof messages[number]) => {messages.push(message);}}
  };
  const source = readFileSync('app/api/incomes/[id]/proforma/route.ts','utf8');
  const {outputText} = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const handlers:Record<string,(req:Request,context:{params:Promise<{id:string}>})=>Promise<Response>> = {};
  runInNewContext(outputText,{exports:handlers,require:(id:string) => dependencies[id],Response,Uint8Array});
  const call = (id:string,body?:object) => {
    const method = body ? 'POST':'GET';
    return handlers[method](new Request('http://localhost/',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
      {params:Promise.resolve({id})});
  };
  return {call,messages,record,rendered};
}

test('download e invio PDF usano il documento corrente, senza invii impliciti',async () => {
  const {call,messages,record} = route();
  const response = await call('3');
  assert.equal(response.headers.get('content-type'),'application/pdf');
  assert.match(response.headers.get('content-disposition')!,/PF-2026-0001.pdf/);
  assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
  assert.equal(messages.length,0);
  const mail = {recipient:'test@example.com',subject:'Ordine',message:'<prova>'};
  assert.equal((await call('4',mail)).status,404);
  assert.equal((await call('3',{...mail,recipient:'errato'})).status,400);
  record.amount=24.40;
  assert.equal((await call('3',mail)).status,409);
  record.proforma.lines[0].quantity='2';
  assert.equal((await call('3',mail)).status,200);
  assert.equal(messages.length,1);
  assert.equal(messages[0].recipient,mail.recipient);
  assert.match(messages[0].htmlBody,/&lt;prova&gt;/);
  assert.equal(messages[0].attachments[0].filename,'PF-2026-0001.pdf');
  assert.equal(messages[0].attachments[0].content.subarray(0,5).toString(),'%PDF-');
});

test('la scelta dei dati di pagamento vale solo per il PDF richiesto',async () => {
  const old = {paymentMethodId:4,method:'PayPal',name:null,fields:[{label:'Email',value:'old@example.com'}],notes:null};
  const current = {...old,fields:[{label:'Email',value:'new@example.com'}]};
  const options = choices.proformaPaymentOptions([current],[old],null);
  assert.deepEqual(options.map(o => o.preferred),[true,false]);
  assert.equal(choices.proformaPaymentOptions([old],[old],null).length,1);
  const {call,rendered,messages,record} = route([current],[old]);
  assert.equal((await call('3',{download:true,payment:options[1].key})).headers.get('content-type'),'application/pdf');
  assert.equal((await call('3',{download:true,payment:null})).status,200);
  assert.equal((await call('3',{download:true,payment:'unknown'})).status,409);
  assert.equal(messages.length,0);
  const mail = {recipient:'test@example.com',subject:'Ordine',message:'Prova'};
  assert.equal((await call('3',{...mail,payment:options[0].key})).status,200);
  assert.equal((await call('3',{...mail,payment:null})).status,200);
  assert.equal((await call('3',{...mail,payment:'unknown'})).status,409);
  assert.equal(messages.length,2);
  assert.deepEqual(structuredClone(rendered),[[current],[],[old],[]]);
  assert.deepEqual(record.proforma.payments,[old]);
});
