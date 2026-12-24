import test from 'node:test';
import assert from 'node:assert/strict';
import {fiscalDocument, lineError, newLine, parseProforma, proformaRates, stepQuantity, summarizeProforma} from '../lib/proforma';
import {incomeVatAmount} from '../lib/cash-register-lines';
import {validateIncomeCredits} from '../lib/income-credits';
import {proformaPdf} from '../lib/proforma-pdf';
import {canConvertIncome} from '../lib/record-conversion';

const first = {description:'Olio',quantity:'2',price:'15,00',unit:'pz',rate:22};
const second = {description:'Farina',quantity:'1,5',unit:'kg',price:'10,00',rate:10};
const documentData = {included:false,lines:[first,second]};

test('proforma con aliquote diverse, quantità frazionaria e acconto', () => {
  const result = parseProforma(JSON.stringify({...documentData, gross:1}))!;
  assert.deepEqual([result.gross,result.vat,result.net],[5310,810,4500]);
  assert.deepEqual([...result.byRate],[[22,660],[10,150]]);
  assert.deepEqual(proformaRates(result.data),[22,10]);
  assert.equal(incomeVatAmount({amount:53.1,vatRate:0,proformaVat:'8.10',isFiscal:true}),8.1);
  const payment = {creditDate:'2026-12-20',paymentMethodId:1,bankId:1,amount:20};
  assert.equal(validateIncomeCredits([payment],result.gross/100).residual.toFixed(2),'33.10');
  assert.throws(() => validateIncomeCredits([{...payment,amount:53.11}],result.gross/100));
  assert.equal(canConvertIncome({incomeType:'STANDARD',recurringIncomeId:null,proformaNumber:'PF-2026-0001'}),false);
});

test('scorporo IVA e precisione a quattro decimali', () => {
  const result = summarizeProforma({included:true,lines:[{...first,quantity:'0.5000',price:'24.4000'}]})!;
  assert.deepEqual([result.net,result.vat,result.gross],[1000,220,1220]);
  const small = summarizeProforma({included:false,lines:['0.10','0.20','0.0050'].map(price => ({...first,price,quantity:'1',rate:0}))})!;
  assert.equal(small.gross,31);
  assert.equal(small.vat,0);
});

test('incasso semplice e rifiuto di voci incomplete o fuori intervallo', () => {
  assert.equal(parseProforma(undefined),null);
  for (const patch of [{quantity:'0'},{price:'-1'},{rate:23},{price:'3.12345'},{description:' '},{unit:''},{price:'9999999999.99'}]) {
    assert.throws(() => parseProforma({included:true,lines:[{...first,...patch}]}));
  }
  assert.throws(() => parseProforma('{'));
  assert.throws(() => parseProforma({included:true,lines:[]}));
  assert.throws(() => parseProforma({included:true,lines:Array(201).fill(first)}));
});

test('PDF multipagina in memoria per righe con descrizioni lunghe', async () => {
  const summary = summarizeProforma({included:false,lines:Array(30).fill({...first,description:'Descrizione estesa '.repeat(10)})})!;
  const party = {name:'Prova',legalName:null,businessName:'Cliente',taxCode:null,address:null,vatNumber:null};
  const pdf = await proformaPdf({company:party,customer:party,number:'PF-2026-0001',orderDate:new Date('2026-12-20'),dueDate:null,iban:null,summary});
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  assert.ok((pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length > 1);
});

test('creazione e modifica ignorano importo e aliquota inviati dal browser per una proforma', async () => {
  const {parseIncomeInput} = await import('../lib/income-input');
  const raw = {customerId:'1',salesChannelId:'1',orderDate:'2026-12-20',dueDate:'2026-12-21',billingPeriod:'2026-12',
    isFiscal:'true',amount:'1',vatRate:'4',proforma:JSON.stringify(documentData)};
  const result = parseIncomeInput(raw);
  assert.equal(result.parsed?.amount,53.1);
  assert.equal(result.parsed?.vatRate,0);
  assert.equal(result.proforma?.vat,810);
  assert.ok(parseIncomeInput({...raw,isFiscal:'false'}).error);
  assert.ok(parseIncomeInput({...raw,proforma:'{}'}).error);
  assert.equal(parseIncomeInput({...raw,proforma:undefined}).parsed?.amount,1);
});

test('le voci nuove e duplicate sono senza IVA in modalità non fiscale e conservano le aliquote al ritorno', () => {
  const draft = {...documentData, lines:[first, second, {...newLine(), description:'Terza', price:'3'}, {...second}]};
  const nonFiscal = fiscalDocument(draft, false);
  assert.deepEqual(nonFiscal.lines.map(line => line.rate), [0,0,0,0]);
  assert.equal(summarizeProforma(nonFiscal)?.vat, 0);
  assert.deepEqual(fiscalDocument(draft, true).lines.map(line => line.rate), [22,10,22,10]);
});

test('la validazione della voce individua il campo da correggere', () => {
  assert.equal(lineError(newLine(),false)?.field, 'description');
  assert.equal(lineError({...first, unit:' '},false)?.field, 'unit');
  assert.equal(lineError({...first, price:'0,0001'},false)?.field, 'price');
  assert.equal(lineError({...first, quantity:'0'},true)?.field, 'quantity');
  assert.equal(lineError(second,true), null);
});

test('i tasti quantità preservano le frazioni e rispettano i limiti delle voci', () => {
  assert.equal(stepQuantity('', 1), '1');
  assert.equal(stepQuantity('1', 1), '2');
  assert.equal(stepQuantity('2,5000', -1), '1,5000');
  assert.equal(stepQuantity('1.0001', -1), '0,0001');
  assert.equal(stepQuantity('0,5', 1), '1,5');
  for (const value of ['1', '1,00', '0,5', '', 'abc']) assert.equal(stepQuantity(value, -1), null);
  assert.equal(stepQuantity('9999999999,9999', 1), null);
});

test('le descrizioni multilinea conservano gli a capo senza duplicare gli importi', async () => {
  const description = Array.from({length:75}, (_, i) => String(i+1)).join('\n');
  const summary = parseProforma(JSON.stringify({...documentData,lines:[{...first,description},second]}))!;
  assert.equal(summary.rows[0].description,description);
  assert.equal(summary.gross,5310);
  const party = {name:'Prova',legalName:null,businessName:'Cliente',taxCode:null,address:null,vatNumber:null};
  const pdf = await proformaPdf({company:party,customer:party,number:'PF-2026-0001',orderDate:new Date('2026-12-20'),dueDate:null,iban:null,summary});
  assert.equal(pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length,2);
});
