import {cache} from 'react';
import {headers} from 'next/headers';
import {getCurrentSession} from '@/lib/auth';

// Share the layout session only within the current server render.
export const getLayoutSession = cache(async () =>
  (await headers()).get('x-tabularium-area') === 'admin' ? null : getCurrentSession()
);
