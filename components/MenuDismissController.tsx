'use client';

import {useEffect} from 'react';
import {installMenuDismissGuard} from '@/lib/menu-dismiss';

export default function MenuDismissController() {
  useEffect(() => installMenuDismissGuard(window, document), []);
  return null;
}
