import {employeeNameSearch} from './live-search';
import type {Prisma} from '@/generated/prisma/client';

type Filters = Record<string, string | string[] | undefined>;

function inputDefault(searchParams: Record<string, string | string[] | undefined>, key: string) {
    const value = searchParams[key];
    return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function decimalFilter(minValue: string, maxValue: string) {
    const min = Number(String(minValue || '').replace(',', '.'));
    const max = Number(String(maxValue || '').replace(',', '.'));
    const filter: Record<string, number> = {};
    if (Number.isFinite(min) && minValue !== '') filter.gte = min;
    if (Number.isFinite(max) && maxValue !== '') filter.lte = max;
    return Object.keys(filter).length ? filter : undefined;
}

export function recurringExpenseWhere(filters: Filters, workspaceId: number, companyId: number) {
    const merchantFilter = inputDefault(filters, 'merchant').trim();
    const descriptionFilter = inputDefault(filters, 'description').trim();
    const categoryFilter = inputDefault(filters, 'categoryId');
    const activeFilter = inputDefault(filters, 'isActive');
    const cadenceFilter = inputDefault(filters, 'cadence');
    const billingModeFilter = inputDefault(filters, 'billingPeriodMode');
    const paymentMethodFilter = inputDefault(filters, 'paymentMethodId');
    const bankFilter = inputDefault(filters, 'bankId');
    const amountMinFilter = inputDefault(filters, 'amountMin');
    const amountMaxFilter = inputDefault(filters, 'amountMax');
    const amountWhere = decimalFilter(amountMinFilter, amountMaxFilter);
    const where: Prisma.RecurringExpenseWhereInput = {workspaceId, companyId};

    if (merchantFilter) {
        where.OR = [
            {merchant: {contains: merchantFilter, mode: 'insensitive'}},
            {supplier: {businessName: {contains: merchantFilter, mode: 'insensitive'}}}
        ];
    }
    const search = inputDefault(filters, 'search').trim();
    if (search) where.AND = [{
        OR: [
            {merchant: {contains: search, mode: 'insensitive'}},
            {supplier: {businessName: {contains: search, mode: 'insensitive'}}},
            {description: {contains: search, mode: 'insensitive'}},
            {employee: {AND: employeeNameSearch(search)}}
        ]
    }];
    if (descriptionFilter) where.description = {contains: descriptionFilter, mode: 'insensitive'};
    if (categoryFilter) where.categoryId = Number(categoryFilter);
    if (activeFilter === 'true') where.isActive = true;
    if (activeFilter === 'false') where.isActive = false;
    if (cadenceFilter) where.cadence = cadenceFilter;
    if (billingModeFilter) where.billingPeriodMode = billingModeFilter;
    if (paymentMethodFilter) where.paymentMethodId = Number(paymentMethodFilter);
    if (bankFilter) where.bankId = Number(bankFilter);
    if (amountWhere) where.amount = amountWhere;
    return where;
}

export function recurringIncomeWhere(filters: Filters, workspaceId: number, companyId: number): Prisma.RecurringIncomeWhereInput {
    const filterValue = (key: string) => {
        const value = filters[key];
        return (Array.isArray(value) ? value[0] ?? '' : value ?? '').trim();
    };
    const search = filterValue('search');
    const customer = filterValue('customer');
    const description = filterValue('description');
    const isActive = filterValue('isActive');
    const cadence = filterValue('cadence');
    const isAutomaticCredit = filterValue('isAutomaticCredit');
    return {
        workspaceId,
        companyId,
        ...(search ? {OR: [
            {customer: {businessName: {contains: search, mode: 'insensitive' as const}}},
            {description: {contains: search, mode: 'insensitive' as const}}
        ]} : {}),
        ...(customer ? {customer: {businessName: {contains: customer, mode: 'insensitive' as const}}} : {}),
        ...(description ? {description: {contains: description, mode: 'insensitive' as const}} : {}),
        ...(['true', 'false'].includes(isActive) ? {isActive: isActive === 'true'} : {}),
        ...(cadence ? {cadence} : {}),
        ...(['true', 'false'].includes(isAutomaticCredit) ? {isAutomaticCredit: isAutomaticCredit === 'true'} : {}),
    };
}
