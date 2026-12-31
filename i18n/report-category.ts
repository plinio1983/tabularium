import type {useTranslations} from 'next-intl';

// Only synthetic categories have reserved IDs. Company-defined names stay unchanged.
export function reportCategoryName(category: {id: number; name: string}, t: ReturnType<typeof useTranslations<'analytics'>>) {
  switch (category.id) {
    case -1: return t('vatBalance');
    case -2: return t('taxesAndContributions');
    case -3: return t('salaries');
    case 0: return t('uncategorised');
    default: return category.name;
  }
}
