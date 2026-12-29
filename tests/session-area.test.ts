import test from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {middleware} from '../middleware';
import {loginDestination, sessionCookies} from '../lib/session-area';

function request(path:string, cookie:string) {
  return middleware(new NextRequest('https://example.test'+path,{headers:{cookie}}));
}

test('la console e l’app richiedono cookie distinti', () => {
  const app = sessionCookies.app.name+'=app';
  const admin = sessionCookies.admin.name+'=admin';
  assert.equal(sessionCookies.admin.path,'/admin');
  assert.equal(request('/admin/users',app).headers.get('location'),'https://example.test/admin/login?next=%2Fadmin%2Fusers');
  assert.equal(request('/expenses',admin).headers.get('location'),'https://example.test/login?next=%2Fexpenses');
  assert.equal(request('/api/incomes',admin).status,401);
  for (const route of ['/admin/users','/expenses']) assert.equal(request(route,app+'; '+admin).status,200);
});

test('la destinazione del login rimane nella propria area', () => {
  assert.equal(loginDestination('/admin/users?_rsc=x&foo=1','admin'),'/admin/users?foo=1');
  assert.equal(loginDestination('/expenses?month=1','app'),'/expenses?month=1');
  for (const path of ['//example.org','/\\example.org','/expenses','/admin/../expenses','/admin/login']) {
    assert.equal(loginDestination(path,'admin'),'/admin');
  }
  for (const path of ['/admin','/admin/users','/expenses/../admin','/logout','//example.org']) {
    assert.equal(loginDestination(path,'app'),'/');
  }
});
