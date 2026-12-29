import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import * as sessionArea from '../lib/session-area';

function load<T>(file:string, mocks:Record<string,unknown>) {
  const {outputText} = ts.transpileModule(readFileSync(file,'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  });
  const exports = {} as T;
  runInNewContext(outputText, {exports,require:(name:string)=>mocks[name]});
  return exports;
}

test('il reset usa il tipo di account associato al token per scegliere il login', async()=>{
  for (const isSystemAdmin of [true,false]) {
    const {resetPasswordAction} = load<typeof import('../app/auth/actions')>('app/auth/actions.ts',{
      'next/navigation':{redirect:(path:string)=>{throw new Error(path);}},
      '@/lib/auth':{hashPassword:()=> 'hash'},
      '@/lib/account-email':{consumePasswordReset:async()=>({id:1,isSystemAdmin})},
      '@/lib/prisma':{prisma:{workspaceMember:{findFirst:async()=>null}}}
    });
    const data = new FormData();
    data.set('token','test');
    data.set('password','test-password');
    data.set('passwordConfirmation','test-password');
    data.set('area',isSystemAdmin?'app':'admin');
    const login = isSystemAdmin ? '/admin/login' : '/login';
    await assert.rejects(resetPasswordAction(data),{message:login+'?passwordReset=1'});
  }
});

test('il rientro Google resta nell’app e gestisce destinazioni non valide',async()=>{
  const {consumeGoogleState} = load<typeof import('../lib/google-auth')>('lib/google-auth.ts',{
    '@/lib/session-area':sessionArea,
    'next/headers':{cookies:async()=>({get:()=>({value:'test'}),delete:()=>{}})}
  });
  assert.equal(await consumeGoogleState('test:%2Fadmin%2Fusers'),'/');
  assert.equal(await consumeGoogleState('test:%2Fexpenses%3Fmonth%3D1'),'/expenses?month=1');
  assert.equal(await consumeGoogleState('test:%ZZ'),null);
});
