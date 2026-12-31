import * as crypto from 'node:crypto';
import {authTranslator} from '../i18n/auth';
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
  runInNewContext(outputText, {exports,process:{env:{APP_URL:'https://example.test',SMTP_HOST:'example.invalid',SMTP_USER:'test',SMTP_PASSWORD:'test'}},require:(name:string)=>mocks[name]});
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

test('verification and password reset emails use the recipient language and escape names', async () => {
  const prior = process.env.ENABLE_MULTILINGUAL;
  try {
    process.env.ENABLE_MULTILINGUAL = 'true';
    const sent: {subject: string; textBody: string; htmlBody: string}[] = [];
    const tokens = {deleteMany() {}, create() {}};
    const email = load<typeof import('../lib/account-email')>('lib/account-email.ts', {
      'node:crypto': crypto,
      '@/i18n/auth': {authTranslator},
      '@/lib/prisma': {prisma: {emailVerificationToken: tokens, passwordResetToken: tokens, $transaction: async () => {}}},
      '@/lib/email': {enqueueEmail: (message: typeof sent[number]) => sent.push(message)}
    });
    const recipient = {id: 1, name: 'Test <Demo>', email: 'test@example.invalid'};
    await email.issueEmailVerification({...recipient, language: 'en'});
    await email.issuePasswordReset({...recipient, language: 'it'});
    await email.issuePasswordReset({...recipient, language: 'en'});
    assert.match(sent[0].subject, /Verify your email address/);
    assert.match(sent[0].textBody, /24 hours/);
    assert.match(sent[1].textBody, /45 minuti/);
    assert.match(sent[2].htmlBody, /45 minutes/);
    for (const message of sent) {
      assert.match(message.htmlBody, /Test &lt;Demo&gt;/);
      assert.match(message.textBody, /Test <Demo>/);
      assert.match(message.htmlBody, /href="https:\/\/example.test\/[^"]+\?token=[a-f0-9]{64}"/);
    }
  } finally {
    if (prior === undefined) delete process.env.ENABLE_MULTILINGUAL;
    else process.env.ENABLE_MULTILINGUAL = prior;
  }
});

test('workspace invitation uses the recipient preference and falls back to Italian for new addresses', async () => {
  const prior = process.env.ENABLE_MULTILINGUAL;
  try {
    process.env.ENABLE_MULTILINGUAL = 'true';
    const sent: {subject: string; htmlBody: string}[] = [];
    const {notifyWorkspaceInvitation} = load<typeof import('../lib/account-email')>('lib/account-email.ts', {
      '@/i18n/auth': {authTranslator},
      '@/lib/prisma': {prisma: {user: {findUnique: async ({where}: {where: {email: string}}) => where.email === 'en@example.invalid' ? {language: 'en'} : null}}},
      '@/lib/email': {enqueueEmail: (message: typeof sent[number]) => sent.push(message)}
    });
    for (const address of ['en@example.invalid', 'new@example.invalid']) {
      assert.equal(await notifyWorkspaceInvitation(address, 'A & B'), true);
    }
    assert.match(sent[0].htmlBody, /7 days/);
    assert.match(sent[0].htmlBody, /A &amp; B/);
    assert.match(sent[1].htmlBody, /7 giorni/);
  } finally {
    if (prior === undefined) delete process.env.ENABLE_MULTILINGUAL;
    else process.env.ENABLE_MULTILINGUAL = prior;
  }
});
