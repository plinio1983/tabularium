import type auth from '@/messages/it/auth.json';
import type tracking from '@/messages/it/tracking.json';
import type settings from '@/messages/it/settings.json';
import type records from '@/messages/it/records.json';
import type analytics from '@/messages/it/analytics.json';
import type navigation from '@/messages/it/navigation.json';
import type common from '@/messages/it/common.json';
import type account from '@/messages/it/account.json';
import type {languages, Language} from './config';

declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof languages)[Language]['locale'];
    Messages: {common: typeof common; account: typeof account; navigation: typeof navigation; analytics: typeof analytics; records: typeof records; settings: typeof settings; tracking: typeof tracking; auth: typeof auth};
  }
}
