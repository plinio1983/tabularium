import {stripFlashSearchParams} from './flash';
import {linkedListContextKeys} from './linked-record-list';

export const recordFilterResetEvent = 'tabularium:record-filter-reset';

export function hasLinkedListContext(params: Pick<URLSearchParams, 'has'>) {
  return linkedListContextKeys.some(key => params.has(key));
}

// Clear before navigation: LiveSearch may remount on the unfiltered URL.
export function prepareRecordFilterReset(href: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(recordFilterResetEvent));
  const [path, query] = href.split('?');
  if (hasLinkedListContext(new URLSearchParams(query))) return;
  try {
    window.localStorage.removeItem(`dmsAccounting.${path.slice(1)}.filters`);
  } catch { /* Reset also works when storage is disabled. */ }
}

export function liveSearchParams(current: string, name: string, value: string) {
  const params = stripFlashSearchParams(new URLSearchParams(current));
  params.delete('new');
  if (value.trim()) params.set(name, value.trim());
  else params.delete(name);
  params.delete('page');
  return params;
}

export function employeeNameSearch(query: string) {
  return query.trim().split(/\s+/).filter(Boolean).map(word => ({
    OR: [
      {firstName: {contains: word, mode: 'insensitive' as const}},
      {lastName: {contains: word, mode: 'insensitive' as const}},
      {employeeCode: {contains: word, mode: 'insensitive' as const}},
      {taxCode: {contains: word, mode: 'insensitive' as const}},
    ],
  }));
}

export function filteredListHref(pathname: string, filters: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    for (const item of Array.isArray(value) ? value : [value]) if (item) params.append(key, item);
  });
  stripFlashSearchParams(params);
  params.delete('new');
  return `${pathname}${params.size ? `?${params}` : ''}`;
}
