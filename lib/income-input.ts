import {z} from 'zod';
import {parseProforma} from './proforma';

const BooleanFromForm = z.preprocess((value) => value === true || value === 'true' || value === 'on' || value === '1', z.boolean());
const InvoiceStatusFromForm = z.preprocess(
  value => value === '' ? null : value,
  z.enum(['NON_INVIATA', 'PARZIALE', 'EMESSA']).optional().nullable()
);

const IncomeSchema = z.object({
  customerId: z.coerce.number().int().positive(),
  salesChannelId: z.coerce.number().int().positive(),
  orderDate: z.string().min(1),
  dueDate: z.string().min(1),
  description: z.string().optional().nullable(),
  amount: z.coerce.number().nonnegative(),
  paymentMethodId: z.coerce.number().int().positive().optional(),
  creditBankId: z.coerce.number().int().positive().optional(),
  creditDate: z.string().optional(),
  isCredited: BooleanFromForm.default(false),
  billingPeriod: z.string().regex(/^\d{4}-\d{2}$/),
  isFiscal: BooleanFromForm.default(true),
  invoiceStatus: InvoiceStatusFromForm,
  vatRate: z.coerce.number().default(22),
  notes: z.string().optional().nullable()
});

export function parseIncomeInput(raw: Record<string, unknown>) {
  let proforma;
  try {
    proforma = parseProforma(raw.proforma);
  } catch {
    return {error: 'Controlla le voci della proforma.'};
  }
  const input = IncomeSchema.safeParse(proforma ? {...raw, amount: proforma.gross / 100, vatRate: proforma.rate} : raw);
  if (!input.success) return {error: 'Dati incasso non validi'};
  const parsed = input.data;
  if (proforma && !parsed.isFiscal && proforma.rows.some(row => row.rate)) {
    return {error: 'IVA non ammessa per un incasso non fiscale.'};
  }
  if (proforma && ![parsed.orderDate, parsed.dueDate].every(value => z.string().date().safeParse(value).success)) {
    return {error: 'Verifica data ordine e scadenza.'};
  }
  return {parsed, proforma};
}
