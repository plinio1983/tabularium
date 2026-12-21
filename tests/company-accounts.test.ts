import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReceivingMethods,validSelection,methodText} from '../lib/company-receiving-methods';
import {copyProforma,summarizeProforma,newLine} from '../lib/proforma';

function input() {
  const data = new FormData();
  for (const key of ['0','2']) {
    data.append('receiving',key);
    data.set('paymentMethodId-'+key,'7');
    data.append('info-'+key,key+'-0');
    data.set('infoLabel-'+key+'-0','Beneficiario');
    data.set('infoValue-'+key+'-0','Demo');
  }
  data.set('methodName-0','Principale');
  data.append('info-0','0-3');
  data.set('infoLabel-0-3','IBAN');
  data.set('infoValue-0-3','it60 x054 2811 1010 0000 0123 456');
  data.set('notes-0','Indicare la causale');
  return data;
}

test('multiple configurations of one method support suggestions and custom fields', () => {
  const data = input();
  data.set('infoLabel-2-0','ID negozio');
  const result = parseReceivingMethods(data);
  assert.ok(result.methods);
  assert.equal(result.methods.length,2);
  assert.equal(result.methods[0].fields[1].value,'IT60X0542811101000000123456');
  assert.equal(result.methods[1].fields[0].label,'ID negozio');
  assert.match(methodText({...result.methods[0],method:'Bonifico'}),/Bonifico · Principale\nBeneficiario: Demo/);
});

test('invalid fields are identified by their stable form keys', () => {
  for (const [label,value] of [['IBAN','IT60X0542811101000000123457'],['Email','invalid'],['SWIFT','abc'],['Altro',' ']]) {
    const data = input();
    data.set('infoLabel-0-3',label);
    data.set('infoValue-0-3',value);
    assert.equal(parseReceivingMethods(data).field,'infoValue-0-3');
  }
});

test('proforma snapshots retain the original data and never accept modified or duplicate selections', () => {
  const payment = {method:'PayPal',paymentMethodId:3,name:null,notes:null,fields:[{label:'Email',value:'demo@example.org'}]};
  const doc = {included:false,lines:[{...newLine(),price:'1',description:'Test'}]};
  const saved = summarizeProforma({...doc,payments:[payment]})!.data.payments!;
  payment.fields[0].value = 'other@example.org';
  assert.equal(saved[0].fields[0].value,'demo@example.org');
  assert.equal(validSelection(saved,[payment]),false);
  assert.equal(validSelection(saved,[payment,...saved]),true);
  assert.equal(validSelection([...saved,...saved],saved),false);
  assert.deepEqual(summarizeProforma({...doc,payments:[]})!.data.payments,[]);
  assert.equal(summarizeProforma(doc)!.data.payments,undefined);
});

test('copied proformas require a fresh payment selection', () => {
  const doc = {included:false,lines:[{...newLine(),price:'1',description:'Test'}]};
  const payment = {method:'PayPal',paymentMethodId:3,name:null,notes:null,fields:[{label:'Email',value:'demo@example.org'}]};
  assert.deepEqual(copyProforma({...doc,payments:[payment]}),{...doc,payments:[]});
  assert.deepEqual(copyProforma(doc),{...doc,payments:[]});
  assert.equal(copyProforma(null),undefined);
});
