import {z} from 'zod';

const optionalText = (max: number) => z.string().trim().max(max).optional().transform(value => value || null);
const optionalDate = z.preprocess(
  value => value === '' || value == null ? null : value,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()
);

export const employeeInputSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  taxCode: optionalText(32),
  employeeCode: optionalText(40),
  email: z.string().trim().max(160).optional().transform(value => value || null).refine(value => !value || z.string().email().safeParse(value).success, 'Email non valida'),
  phone: optionalText(40),
  iban: optionalText(64),
  hiredAt: optionalDate,
  terminatedAt: optionalDate,
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
  internalNotes: optionalText(2000)
}).superRefine((value, context) => {
  if (value.hiredAt && value.terminatedAt && value.terminatedAt < value.hiredAt) {
    context.addIssue({code: 'custom', path: ['terminatedAt'], message: 'La cessazione non può precedere l’assunzione'});
  }
});

export type EmployeeInput = z.infer<typeof employeeInputSchema>;

export function employeePersistenceData(input: EmployeeInput) {
  return {
    ...input,
    hiredAt: input.hiredAt ? new Date(`${input.hiredAt}T00:00:00.000Z`) : null,
    terminatedAt: input.terminatedAt ? new Date(`${input.terminatedAt}T00:00:00.000Z`) : null
  };
}

export function employeeDisplayName(employee: {firstName: string; lastName: string}) {
  return `${employee.lastName} ${employee.firstName}`.trim();
}

type EmployeeName = {firstName: string; lastName: string};

export function payrollDetailName(expense: {
  expenseType: string;
  employee: EmployeeName | null;
  category: {code: string} | null;
  description: string | null;
  merchant: string;
  supplier: {businessName: string} | null;
}, employees: EmployeeName[]) {
  let employee = expense.employee;
  // Legacy salaries used the employee's first name as the supplier name.
  if (!employee && expense.expenseType === 'STANDARD' && expense.category?.code === 'DIP'
      && expense.description?.trim().toLowerCase() === 'stipendio') {
    const name = (expense.supplier?.businessName || expense.merchant).trim().toLowerCase();
    const matches = employees.filter(person => person.firstName.trim().toLowerCase() === name);
    if (matches.length === 1) employee = matches[0];
  }
  return employee ? `${employee.firstName} ${employee.lastName}`.trim() : null;
}

export function employeeCompensationTotals(expenses: Array<{
  amount: number | string | {toString(): string};
  payments: Array<{amount: number | string | {toString(): string}}>;
}>) {
  return expenses.reduce((totals, expense) => {
    const paid = expense.payments.reduce((sum, payment) => sum + Number(payment.amount.toString()), 0);
    totals.paid += paid;
    totals.toPay += Math.max(0, Number(expense.amount.toString()) - paid);
    return totals;
  }, {paid: 0, toPay: 0});
}
