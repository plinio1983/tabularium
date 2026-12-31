import tracking from '../messages/it/tracking.json';
import settings from '../messages/it/settings.json';
import records from '../messages/it/records.json';
import analytics from '../messages/it/analytics.json';
import {createTranslator} from 'next-intl';
import common from '../messages/it/common.json';
import navigation from '../messages/it/navigation.json';

// Component tests that run outside React use the same ICU catalogs as the application.
export const testIntl = {
  useLocale: () => 'it-IT',
  useTranslations: (namespace: 'common' | 'navigation' | 'analytics' | 'records' | 'settings' | 'tracking') =>
    createTranslator({locale: 'it-IT', messages: {common, navigation, analytics, records, settings, tracking}, namespace})
};

export const testServerIntl = {
  getLocale: async () => testIntl.useLocale(),
  getTranslations: async (namespace: Parameters<typeof testIntl.useTranslations>[0]) => testIntl.useTranslations(namespace)
};
