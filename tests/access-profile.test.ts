import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import ts from 'typescript';
import * as policy from '../lib/access-profile';
import * as sessionArea from '../lib/session-area';

const require = createRequire(import.meta.url);
function auth(permissions:string[], allowedCompanyIds=[2]) {
  const membership = {workspaceId:1,workspace:{id:1},role:'VIEWER',accessProfileId:9,
    allowedCompanyIds,accessProfile:{workspaceId:1,permissions}};
  const prisma = {
    authSession:{findMany:async()=>[{id:1,workspaceId:1,userId:2,user:{isSystemAdmin:false,isActive:true,emailVerifiedAt:new Date()},
      activeCompanyId:1,expiresAt:new Date(Date.now()+60000)}],updateMany:async()=>({count:1})},
    workspaceMember:{findMany:async()=>[membership]},
    company:{findMany:async({where}:any)=>[1,2].filter(id=>where.id.in.includes(id)).map(id=>({id}))}
  };
  const mocks: Record<string,unknown> = {
    'next/headers':{cookies:async()=>({getAll:()=>[{value:'test'}]})},
    'next/navigation':{redirect:(path:string)=>{throw Error(path);}},
    './session-area':sessionArea,'./access-profile':policy,'@/lib/prisma':{prisma}
  };
  const output = ts.transpileModule(readFileSync('lib/auth.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports = {} as typeof import('../lib/auth');
  runInNewContext(output.outputText,{exports,require:(name:string)=>mocks[name] ?? require(name)});
  return exports;
}

test('tracking in lettura permette solo schede e documenti della società assegnata',async()=>{
  const a=auth(['tracking']);
  assert.equal((await a.requireWorkspace('/product-trackings')).company.id,2);
  assert.ok(await a.getWorkspaceContext('tracking'));
  assert.equal(await a.getWorkspaceContext(),null);
  assert.equal(await a.getWorkspaceContext('trackingManage'),null);
  await assert.rejects(a.requireWorkspaceRole(a.workspaceOperationalRoles,'/product-trackings'),/area/);
  await assert.rejects(a.requireWorkspace('/product-trackings/new'),/area/);
  const access=await a.getWorkspaceApiAccess(a.workspaceOperationalRoles,'trackingManage');
  assert.equal(access.ok ? 200 : access.status,403);
});

test('la gestione tracking non concede accesso agli altri moduli o alla gestione utenti',async()=>{
  const a=auth(['trackingManage']);
  assert.ok(await a.requireWorkspaceRole(a.workspaceOperationalRoles,'/product-trackings/new'));
  assert.ok(await a.getWorkspaceContext('tracking'));
  assert.ok((await a.getWorkspaceApiAccess(a.workspaceOperationalRoles,'trackingManage')).ok);
  assert.ok(!(await a.getWorkspaceApiAccess(a.workspaceOperationalRoles)).ok);
  for (const page of ['/','/incomes','/expenses','/settings/permissions','/settings/permissions/profiles','/settings/permissions/users','/suppliers','/employees']) {
    await assert.rejects(a.requireWorkspace(page),/area/);
  }
});

test('cassa, liste, configurazione dei pagamenti e sospensione restano indipendenti',async()=>{
  const a=auth(['register','receipts']);
  assert.ok((await a.getWorkspaceApiAccess(a.workspaceOperationalRoles,'register')).ok);
  await assert.rejects(a.requireWorkspaceRole(a.workspaceManagementRoles,'/settings/payment-credit'),/area/);
  await assert.rejects(a.requireWorkspace('/incomes'),/area/);
  const b=auth(['payments']);
  assert.ok(await b.requireWorkspaceRole(b.workspaceManagementRoles,'/settings/payment-credit'));
  assert.equal((await b.getWorkspaceApiAccess(b.workspaceOperationalRoles,'register')).ok,false);
  const c=auth(['trackingManage'],[]);
  await assert.rejects(c.requireWorkspace('/area'),/unavailable/);
  assert.equal(await c.getWorkspaceContext('tracking'),null);
  assert.equal(policy.allows({workspaceId:1,accessProfile:{workspaceId:2,permissions:['tracking']}},'tracking'),false);
});

test('cassa: inserimento, storico, modifica e rimozione sono separati',async()=>{
  for (const grant of ['register','receipts','receiptEdit','receiptDelete'] as const) {
    const a=auth([grant]);
    for (const action of ['register','receiptEdit','receiptDelete'] as const) {
      const result=await a.getWorkspaceApiAccess(a.workspaceOperationalRoles,action);
      assert.equal(result.ok,action===grant);
      if (result.ok) assert.equal(result.current.company.id,2);
    }
    assert.equal(!!await a.getWorkspaceContext('receipts'),grant!=='register');
  }
});

test('tracking: la sola consultazione esclude creazione, modifica e rimozione',async()=>{
  for (const grant of ['tracking','trackingCreate','trackingEdit','trackingDelete'] as const) {
    const a=auth([grant]);
    assert.ok(await a.getWorkspaceContext('tracking'));
    assert.equal(!!await a.getWorkspaceContext('trackingSupplierLookup'),grant==='trackingCreate'||grant==='trackingEdit');
    for (const action of ['trackingCreate','trackingEdit','trackingDelete'] as const) {
      assert.equal((await a.getWorkspaceApiAccess(a.workspaceOperationalRoles,action)).ok,action===grant);
    }
    for (const path of ['/product-trackings','/product-trackings/new']) {
      const result=a.requireWorkspaceRole(a.workspaceOperationalRoles,path);
      if (grant===(path.endsWith('/new')?'trackingCreate':'trackingEdit')) await result;
      else await assert.rejects(result,/area/);
    }
  }
  assert.deepEqual(policy.effectiveGrants(['trackingManage']),['tracking','trackingCreate','trackingEdit','trackingDelete']);
});

test('impostazioni: ogni operazione richiede la sua autorizzazione, inclusa la cassa',async()=>{
  for (const section of ['categories','payments','channels','authorities'] as const) {
    const view=`${section}View` as const;
    const path=policy.grants[view][2];
    const operations=policy.grantKeys.filter(k=>policy.requiresView[k]===view);
    for(const grant of [view,...operations]) {
      const a=auth([grant]);
      await a.requireWorkspaceRole(a.workspaceManagementRoles,path);
      for(const action of operations) {
        const result=a.requireWorkspaceRole(a.workspaceManagementRoles,path,action);
        if(action===grant) await result;
        else await assert.rejects(result,/area/);
      }
    }
    // Il profilo storico degli enti consentiva solo l'archiviazione.
    assert.deepEqual(policy.effectiveGrants([section]),[view,...operations.filter(key=>key!=='authoritiesDelete')]);
  }
});

test('scontrini: le dipendenze e i filtri per autore restano separati per operazione',()=>{
  const context=(permissions:string[])=>({
    membership:{workspaceId:1,accessProfileId:9,accessProfile:{workspaceId:1,permissions}},
    user:{id:23}
  });
  const own={receiptCreatorId:23};
  const others={OR:[{receiptCreatorId:{not:23}},{receiptCreatorId:null}]};
  const none={OR:[]};
  for (const action of ['receipts','receiptEdit','receiptDelete'] as const) {
    const [mine,theirs]=policy.receiptOperations[action];
    assert.deepEqual(policy.receiptScope(context([mine]),action),own);
    assert.deepEqual(policy.receiptScope(context([theirs]),action),others);
    assert.deepEqual(policy.receiptScope(context([mine,theirs]),action),{});
    assert.deepEqual(policy.receiptScope(context([action]),action),{});
    assert.deepEqual(policy.receiptScope(context(['register']),action),none);
    assert.deepEqual(policy.receiptScope(context([mine]),'receipts'),own);
    assert.deepEqual(policy.receiptScope(context([theirs]),'receipts'),others);
  }
  const cashier=context(['receiptViewOthers','receiptDeleteOwn']);
  assert.deepEqual(policy.receiptScope(cashier,'receipts'),{});
  assert.deepEqual(policy.receiptScope(cashier,'receiptEdit'),none);
  assert.deepEqual(policy.receiptScope(cashier,'receiptDelete'),own);
  assert.deepEqual(policy.receiptScope({membership:{workspaceId:1},user:{id:23}},'receiptDelete'),{});
});
