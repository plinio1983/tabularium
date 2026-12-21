import test from 'node:test';
import assert from 'node:assert/strict';
import {addressFields, companyLocations, emptyLocation, parseCompanyProfile, websiteUrl} from '../lib/company-profile';

function profile() {
  const form = new FormData();
  for (const key of ['name','legalName','taxCode','vatNumber','pec','sdiCode','phone','mobile','email','website']) form.set(key,'');
  form.set('name',' Azienda Demo ');
  form.set('website','www.example.com');
  form.set('phone',' +39 123456 ');
  for (const key of ['0','2']) {
    form.append('site',key);
    for (const [field] of addressFields) form.set(field+'-'+key,'');
  }
  form.set('street-0','Via Roma');
  form.set('number-0','12');
  form.set('postalCode-0','00100');
  form.set('city-0','Roma');
  form.set('label-2','Magazzino');
  form.set('city-2','Milano');
  return form;
}

test('company profile preserves locations, updates the PDF address and accepts only profile fields', () => {
  const form = profile();
  form.set('workspaceId','55');
  form.set('isActive','false');
  form.set('code','CHANGED');
  const result = parseCompanyProfile(form);
  assert.ok(result.success);
  const company = result.data;
  assert.equal(company.name,'Azienda Demo');
  assert.equal(company.phone,'+39 123456');
  assert.equal(company.mobile,null);
  assert.equal(company.address,'Via Roma 12, 00100 Roma');
  assert.deepEqual(companyLocations(company),company.locations);
  assert.equal(company.locations[1].label,'Magazzino');
  for (const key of ['code','workspaceId','isActive']) assert.ok(!(key in company));
});

test('legacy legal address edits preserve the additional offices', () => {
  const extra = {...emptyLocation('Filiale'), city:'Pisa'};
  const address = 'Via Verdi 21, Milano';
  const [legal,other] = companyLocations({address,locations:[emptyLocation(),extra]});
  assert.equal(legal.street,address);
  assert.deepEqual(other,extra);
  assert.equal(companyLocations({address,locations:null})[0].street,address);
});

test('profile validation rejects incomplete offices, invalid contacts and unsafe links', () => {
  for (const [key,value] of [['name','  '],['city-2',''],['email','invalid'],['pec','invalid'],['website','javascript:alert(1)'],['website','invalid website'],['street-0','a'.repeat(240)]]) {
    const form = profile();
    form.set(key,value);
    assert.equal(parseCompanyProfile(form).success,false,key);
  }
  assert.equal(websiteUrl('www.example.com'),'https://www.example.com/');
  assert.equal(websiteUrl('data:text/html,test'),null);
});
