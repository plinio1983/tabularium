import {headers} from 'next/headers';
import {getRequestConfig} from 'next-intl/server';
import {languages} from './config';
import {preferredLanguage} from './preference';
import {getAdminSession} from '@/lib/auth';
import {getLayoutSession} from './session';
import {DEFAULT_COMPANY_TIME_ZONE} from '@/lib/company-time';

export default getRequestConfig(async () => {
  const current = await getLayoutSession();
  const admin = (await headers()).get('x-tabularium-area') === 'admin';
  const session = admin ? await getAdminSession() : current;
  const language = await preferredLanguage(session?.user.language);
  const [common, account, navigation, analytics, records, settings, tracking, auth] = await Promise.all([
    import(`../messages/${language}/common.json`),
    import(`../messages/${language}/account.json`),
    import(`../messages/${language}/navigation.json`),
    import(`../messages/${language}/analytics.json`),
    import(`../messages/${language}/records.json`),
    import(`../messages/${language}/settings.json`),
    import(`../messages/${language}/tracking.json`),
    import(`../messages/${language}/auth.json`),
  ]);
  return {
    locale: languages[language].locale,
    timeZone: current?.company?.timeZone ?? DEFAULT_COMPANY_TIME_ZONE,
    messages: {common: common.default, account: account.default, navigation: navigation.default, analytics: analytics.default, records: records.default, settings: settings.default, tracking: tracking.default, auth: auth.default},
  };
});
