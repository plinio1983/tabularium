import {languages, type Language} from '../i18n/config';
import {exportText} from '../i18n/exports';
import {methodTitle} from './company-receiving-methods';
import PDFDocument from 'pdfkit';
import {join} from 'node:path';
import {euroCents, type summarizeProforma} from './proforma';

type Party = {address:string|null; vatNumber:string|null};
type DocumentData = {
  company: Party & {name:string; legalName:string|null; taxCode:string|null};
  customer: Party & {businessName:string};
  number:string;
  orderDate:Date;
  dueDate:Date|null;
  iban:string|null;
  summary:NonNullable<ReturnType<typeof summarizeProforma>>;
};
const navy = '#193354', blue = '#195ba8', muted = '#47627d';

export function proformaPdf({company,customer,number,orderDate,dueDate,iban,summary}:DocumentData, language: Language = 'it') {
  const t = exportText(language);
  const locale = languages[language].locale;
  const date = (d: Date) => d.toLocaleDateString(locale, {timeZone: 'UTC'});
  const money = (n: number) => euroCents(n, locale).replace(/\s/g,' ');
  const doc = new PDFDocument({size:'A4',margin:0,info:{Title:'Proforma '+number, Author:company.legalName || company.name}});
  const chunks:Buffer[] = [];
  const output = new Promise<Buffer>((resolve,reject) => {
    doc.on('data',chunk => chunks.push(chunk));
    doc.once('error',reject);
    doc.once('end',() => resolve(Buffer.concat(chunks)));
  });
  for (const weight of [400,700]) doc.registerFont(String(weight),join(process.cwd(),'node_modules/@fontsource/noto-sans/files',`noto-sans-latin-${weight}-normal.woff`));
  function text(value:string,x:number,y:number,width:number,size=9,bold=false,right=false,color=navy) {
    doc.font(bold?'700':'400').fontSize(size).fillColor(color).text(value,x,y,{width,align:right?'right':'left'});
    return doc.y;
  }
  let page = 0;
  function header() {
    if (page++) doc.addPage();
    doc.rect(36,30,523,3).fill(blue);
    text(t('Fattura proforma'),36,44,300,18,true);
    text(number,340,46,219,15,true,true,blue);
    text(t('Documento proforma privo di valore fiscale.'),36,792,415,8,false,false,muted);
    text(t('Pagina')+' '+page,460,792,99,8,false,true,muted);
  }
  header();
  text(t('Data ordine')+'  '+date(orderDate)+(dueDate ? '     '+t('Scadenza')+'  '+date(dueDate):''),36,76,523,10);
  function party(x:number,label:string,name:string,details:Party,code?:string|null) {
    text(label,x,115,245,8,true,false,blue);
    let y = text(name,x,131,245,11,true);
    for (const line of [details.address,details.vatNumber && t('P. IVA')+' '+details.vatNumber,code && t('C.F.')+' '+code]) {
      if (line) y = text(line.replace(/\s+/g,' '),x,y+3,245,9,false,false,muted);
    }
    return y;
  }
  let y = Math.max(party(36,t('EMITTENTE'),company.legalName || company.name,company,company.taxCode),
    party(308,t('CLIENTE'),customer.businessName,customer))+24;
  const columns = [164,75,78,40,67,85];
  function row(values:string[],heading=false) {
    let x = 43;
    let end = y;
    for (const [i,value] of values.entries()) {
      end = Math.max(end,text(value,x,y+7,columns[i]-6,heading?8:9,heading || i===5,i>0));
      x += columns[i];
    }
    y = end+8;
    doc.rect(36,y-1,523,0.6).fill('#d4dfed');
  }
  function table() {
    text(t(summary.data.included ? 'Prezzi unitari IVA inclusa  ·  Importi in euro' : 'Prezzi unitari IVA esclusa  ·  Importi in euro'),36,y,523,9,false,false,muted);
    y += 20;
    row([t('Descrizione'),t('Quantità'),t('Prezzo unit.'),t('IVA'),t('Imposta'),t('Totale')],true);
  }
  table();
  const descriptionHeight = (value:string) =>
    doc.font('400').fontSize(9).heightOfString(value,{width:columns[0]-6});
  for (const item of summary.rows) {
    const name = item.description.replace(/\r\n?/g,'\n').replace(/[^\S\n]+/g,' ');
    let amounts = [item.quantity.replace('.',language === 'it' ? ',' : '.')+' '+(item.unit === 'pz' || item.unit === 'mt' ? t(item.unit) : item.unit),item.price.replace('.',language === 'it' ? ',' : '.'),item.rate+'%',money(item.vat),money(item.gross)];
    const height = descriptionHeight(name);
    if (height <= 600) {
      if (y + Math.max(50,height) + 18 > 765) {header(); y=90; table();}
      row([name,...amounts]);
      continue;
    }

    // Only explicit line breaks can make a 240-character item taller than a page.
    // Split at those breaks, printing the amounts just once.
    let chunk = '';
    for (const paragraph of name.split('\n')) {
      const line = paragraph || '\u00a0';
      const next = chunk ? chunk+'\n'+line : line;
      if (y + Math.max(50,descriptionHeight(next)) + 18 > 765) {
        if (chunk) {row([chunk,...amounts]); amounts = [];}
        header();
        y=90;
        table();
        chunk = line;
      } else chunk = next;
    }
    row([chunk,...amounts]);
  }
  // The two columns start on the same baseline and flow independently.
  const paymentWidth = 245;
  const blocks = (summary.data.payments ?? []).map(payment => {
    const heading = methodTitle(payment).replace(/\s+/g,' ');
    const rows = payment.fields.map(field => field.label+': '+field.value);
    if (payment.notes) rows.push(payment.notes);
    const lines = rows.map(row => {
      const value = row.replace(/\s+/g,' ');
      const height = doc.font('400').fontSize(9).heightOfString(value,{width:paymentWidth});
      return {value,height};
    });
    const titleHeight = doc.font('700').fontSize(10).heightOfString(heading,{width:paymentWidth}) + 6;
    const height = titleHeight + lines.reduce((total,line) => total+line.height+4,0);
    // Oversized methods can continue on another page, but keep the first field with the title.
    const required = height <= 680 ? height : titleHeight + lines[0].height;
    return {heading,lines,required};
  });
  const totalsHeight = (1+summary.byRate.size)*20 + 37;
  y += 20;
  if (y+Math.max(totalsHeight,blocks[0]?.required ?? 0) > 770) {header(); y=90;}
  let paymentY = y;
  if (iban && summary.data.payments === undefined) {
    text(t('BONIFICO BANCARIO'),36,y,243,8,true,false,blue);
    const end = text('IBAN '+iban,36,y+17,243);
    text(t('Causale')+' '+number,36,end+5,243);
  }
  for (const [label,amount] of [[t('Imponibile'),summary.net],...[...summary.byRate].map(([rate,tax]) => [t('IVA')+' '+rate+'%',tax] as const)] as const) {
    text(label,315,y,110); text(money(amount),425,y,127,9,false,true); y+=20;
  }
  doc.rect(307,y,252,37).fill('#eaf2fe');
  text(t('Totale'),315,y+8,78,12,true);
  text(money(summary.gross),393,y+8,159,12,true,true,blue);
  for (const block of blocks) {
    if (paymentY + block.required > 770) {header(); paymentY=90;}
    const drawHeading = (top:number) => text(block.heading,36,top,paymentWidth,10,true,false,blue)+6;
    paymentY = drawHeading(paymentY);
    for (const line of block.lines) {
      if (paymentY+line.height > 770) {
        header();
        paymentY = drawHeading(90);
      }
      paymentY = text(line.value,36,paymentY,paymentWidth)+4;
    }
    paymentY += 12;
  }
  doc.end();
  return output;
}
