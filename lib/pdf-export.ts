import {languages, type Language} from '../i18n/config';
import {exportText} from '../i18n/exports';
import PDFDocument from 'pdfkit';
import {join} from 'node:path';
import type {ExportData} from './export-data';
import {exportLabels} from './export-labels';
import {exportReport, italianDate} from './export-report';

type Context = {language?: Language; company: string; timeZone: string; today: string; filters: URLSearchParams | null};
const navy = '#132e54', muted = '#506581', accent = '#2459bd';
const statusColor: Record<string, string> = {
  Scaduto: '#b42318', Parziale: '#8a6400', 'In attesa': '#8a6400', Attivo: '#19733b', Attiva: '#19733b',
  Accreditato: '#19733b', Pagato: '#19733b',
};
const labels: Record<string, string> = {
  search: 'Ricerca', businessName: 'Ragione sociale', dateQuick: 'Periodo', dateYear: 'Anno', view: 'Vista',
  orderDateFrom: 'Dal', orderDateTo: 'Al', dateFrom: 'Dal', dateTo: 'Al', exportFrom: 'Dal', exportTo: 'Al',
  dueDateFrom: 'Scadenza dal', dueDateTo: 'Scadenza al', creditDateFrom: 'Accredito dal', creditDateTo: 'Accredito al',
  billingPeriodFrom: 'Competenza da', billingPeriodTo: 'Competenza a', merchant: 'Fornitore', supplierQuick: 'Fornitore',
  customer: 'Cliente', customerQuick: 'Cliente', description: 'Descrizione', product: 'Prodotto', amount: 'Importo',
  category: 'Categoria', paymentStatus: 'Pagamento', creditStatus: 'Accredito', invoiceStatus: 'Fattura', status: 'Stato',
  salesChannel: 'Canale', paymentMethod: 'Metodo', fiscal: 'Fiscale', declared: 'Dichiarata', cadence: 'Cadenza', isActive: 'Attiva',
};
function filterSummary(t: ReturnType<typeof exportText>, filters: Context['filters'], period?: string[]) {
  if (!filters) return t('Selezione manuale');
  const skip = new Set(['page', 'mobileList', 'listReturnTo', 'returnTo', 'source', 'ids', 'sort', 'direction', 'mobileSort', 'bulkAction']);
  const parts: string[] = [];
  if (period?.some(Boolean)) {
    const [from, to] = period;
    const display = (date: string) => date.length === 10 ? italianDate(date) : date.split('-').reverse().join('/');
    if (from) parts.push(t('Dal') + ': ' + display(from));
    if (to) parts.push(t('Al') + ': ' + display(to));
    for (const key of ['dateQuick', 'dateYear', 'billingPeriodQuick', 'billingPeriodFrom', 'billingPeriodTo', 'billingPeriodYear', 'period', 'billingPeriod']) skip.add(key);
    if (filters.get('orderDateFrom') === from) skip.add('orderDateFrom');
    if (filters.get('orderDateTo') === to) skip.add('orderDateTo');
    if (filters.get('creditDateFrom') === from) skip.add('creditDateFrom');
    if (filters.get('creditDateTo') === to) skip.add('creditDateTo');
  }
  for (const [key, raw] of filters) {
    if (!raw || skip.has(key) || !/^[a-zA-Z]+$/.test(key)) continue;
    const value = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? italianDate(raw)
      : raw === 'all' ? t('Tutti') : raw === 'true' ? t('Sì') : raw === 'false' ? t('No') : raw;
    parts.push(`${labels[key] ? t(labels[key]) : key.replace(/([A-Z])/g, ' $1')}: ${value}`);
  }
  return parts.join('   /   ') || t('Tutti i risultati della ricerca');
}

export async function pdfDownload(data: ExportData, context: Context, filename: string) {
  const language = context.language ?? 'it';
  const locale = languages[language].locale;
  const t = exportText(language);
  const colors = new Map(Object.entries(statusColor).map(([label, color]) => [t(label), color]));
  const title = t(exportLabels[data.entity]);
  const currency = new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR'});
  const money = (cents: number) => currency.format(cents / 100).replace(/\s/g, ' ');
  const report = exportReport(data, context.today, context.timeZone, language);
  const doc = new PDFDocument({size: 'A4', layout: 'landscape', margin: 0, bufferPages: true,
    info: {Title: title, Author: context.company, Creator: 'Tabularium'}});
  const chunks: Buffer[] = [];
  const output = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', chunk => chunks.push(chunk));
    doc.once('error', reject);
    doc.once('end', () => resolve(Buffer.concat(chunks)));
  });
  const fonts = join(process.cwd(), 'node_modules/@fontsource/noto-sans/files');
  doc.registerFont('regular', join(fonts, 'noto-sans-latin-400-normal.woff'));
  doc.registerFont('bold', join(fonts, 'noto-sans-latin-700-normal.woff'));
  const logo = join(process.cwd(), 'public/img/tabularium-logo-horiz.png');
  const left = 30, width = doc.page.width - 2 * left, bottom = doc.page.height - 44;
  const scale = width / report.columns.reduce((sum, [,w]) => sum + w, 0);
  let x = left;
  const columns = report.columns.map(([name, weight, style]) => {
    const w = weight * scale;
    const column = {name, x: x + 5, w: w - 10, style};
    x += w;
    return column;
  });
  function text(value: string, x: number, y: number, size: number, color: string, bold = false, right = false) {
    doc.font(bold ? 'bold' : 'regular').fontSize(size).fillColor(color);
    doc.text(value, right ? x - doc.widthOfString(value) : x, y, {lineBreak: false});
  }
  function wrap(value: string, maxWidth: number, size: number, bold = false) {
    doc.font(bold ? 'bold' : 'regular').fontSize(size);
    const lines: string[] = [];
    let line = '';
    for (const word of value.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (doc.widthOfString(next) <= maxWidth) {line = next; continue;}
      if (line) lines.push(line);
      line = '';
      for (const char of word) {
        if (doc.widthOfString(line + char) > maxWidth) {lines.push(line); line = '';}
        line += char;
      }
    }
    lines.push(line);
    return lines;
  }

  let y = 0;
  function header(first: boolean) {
    if (!first) doc.addPage();
    doc.image(logo, left, 22, {width: 108});
    const company = wrap(context.company, width - 190, 10, true);
    company.forEach((line, i) => text(line, left + width, 19 + i * 14, 10, navy, true, true));
    y = 20 + company.length * 14;
    text(t('Esportato il') + ' ' + italianDate(context.today), left + width, y, 9, muted, false, true);
    y += 20;
    text(title, left, y, 19, navy, true);
    text(data.count.toLocaleString(locale) + ' ' + t(data.count === 1 ? 'elemento' : 'elementi'), left + width, y + 8, 10, accent, true, true);
    y += 32;
    if (first) {
      const filters = wrap(filterSummary(t, context.filters, data.period), width, 9);
      for (const line of filters) {
        if (y > bottom - 110) {doc.addPage(); y = 30;}
        text(line, left, y, 9, muted);
        y += 13;
      }
      y += 8;
      if (report.totals) {
        const colWidth = width / report.totals.length;
        report.totals.forEach(([label, amount], index) => {
          const start = left + index * colWidth;
          doc.roundedRect(start, y, colWidth - 5, 43, 5).fill('#eef4fc');
          text(label, start + 11, y + 5, 8, muted, true);
          text(money(amount), start + 11, y + 16, 14, navy, true);
        });
        y += 55;
      }
    }
    doc.rect(left, y, width, 23).fill(navy);
    for (const c of columns) {
      const right = c.style === 'money';
      text(c.name, c.x + (right ? c.w : 0), y + 6, 8, '#ffffff', true, right);
    }
    y += 23;
  }
  header(true);
  for (const [index, row] of report.rows.entries()) {
    const cells = columns.map((col, i) => {
      const value = row[i];
      const label = col.style === 'money' ? money(Number(value)) : String(value ?? '').trim() || '–';
      const bold = !!col.style;
      const color = col.style === 'status' ? colors.get(label) ?? muted : navy;
      return {col, bold, color, lines: wrap(label, col.w, 8, bold)};
    });
    const lines = Math.max(...cells.map(c => c.lines.length));
    if (y + lines * 12 + 10 > bottom) header(false);
    // Keep ordinary rows together and continue exceptionally long cells on the next page.
    for (let offset = 0; offset < lines;) {
      const take = Math.min(lines - offset, Math.floor((bottom - y - 10) / 12));
      if (take < 1) throw new Error('Spazio insufficiente per la tabella');
      const height = take * 12 + 10;
      if (index % 2) doc.rect(left, y, width, height).fill('#f3f6fa');
      for (const cell of cells) {
        const {col, bold, color} = cell;
        const right = col.style === 'money';
        cell.lines.slice(offset, offset + take).forEach((line, i) =>
          text(line, col.x + (right ? col.w : 0), y + 5 + i * 12, 8, color, bold, right));
      }
      y += height;
      offset += take;
      if (offset < lines) header(false);
    }
  }
  const pages = doc.bufferedPageRange().count;
  for (let i = 0; i < pages; i++) {
    doc.switchToPage(i);
    doc.rect(left, bottom + 7, width, 0.6).fill('#cfdbea');
    text('Tabularium   /   ' + title, left, bottom + 14, 8, muted);
    text(`${t('Pagina')} ${i + 1} ${t('di')} ${pages}`, left + width, bottom + 14, 8, muted, false, true);
  }
  doc.end();
  return new Response(new Uint8Array(await output), {headers: {
    'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'private, no-store',
  }});
}
