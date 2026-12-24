'use client';

import {useLayoutEffect, useRef, type ComponentPropsWithoutRef} from 'react';

type Props = Omit<ComponentPropsWithoutRef<'textarea'>, 'rows' | 'value'> & {value: string};

export default function AutoGrowTextarea({value, ...props}: Props) {
    const ref = useRef<HTMLTextAreaElement>(null);

    useLayoutEffect(() => {
        const field = ref.current;
        if (!field || CSS.supports('field-sizing', 'content')) return;

        // Also measure when a collapsed Proforma row or wizard step becomes visible.
        let width = 0;
        const fit = () => {
            width = field.clientWidth;
            if (!width) return;
            const scroll = field.scrollTop;
            field.style.height = 'auto';
            field.style.height = field.scrollHeight + 'px';
            field.scrollTop = scroll;
        };
        fit();
        const observer = new ResizeObserver(() => {
            if (field.clientWidth !== width) fit();
        });
        observer.observe(field);
        return () => observer.disconnect();
    }, [value]);

    return <span className="auto-grow-field">
        <textarea {...props} ref={ref} value={value} rows={1} enterKeyHint="enter"/>
    </span>;
}
