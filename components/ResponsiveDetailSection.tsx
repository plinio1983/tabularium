'use client';

import {useEffect, useRef, type ReactNode} from 'react';

export default function ResponsiveDetailSection({children, className}: {
    children: ReactNode;
    className: string;
}) {
    const ref = useRef<HTMLDetailsElement>(null);

    useEffect(() => {
        if (ref.current) ref.current.open = !window.matchMedia('(max-width: 760px)').matches;
    }, []);

    return <details ref={ref} className={className}>{children}</details>;
}
