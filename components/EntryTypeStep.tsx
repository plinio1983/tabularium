'use client';

import {useTranslations} from 'next-intl';
import type {ReactNode} from 'react';

export default function EntryTypeStep({title, totalSteps, confirmed, children, className = ''}: {
    title?: string; className?: string; totalSteps: number; confirmed: boolean; children: ReactNode;
}) {
    const tr = useTranslations('records');
    return <section className={`form app-record-form single-expense-form expense-creation-type-step app-form-wizard app-form-wizard-current-1 ${confirmed ? 'is-complete' : ''} ${className}`.trim()}>
        <div className="app-form-wizard-header full">
            <div className="app-form-wizard-heading">
                <span>{tr('step1Of')} {totalSteps}</span><strong><span>{title ?? tr('expenseType2')}</span></strong>
            </div>
            <div className="app-form-wizard-progress" aria-label={tr('step1Of2', {v0: totalSteps})}>
                <span style={{width: `${100 / totalSteps}%`}}/>
            </div>
        </div>
        {children}
    </section>;
}
