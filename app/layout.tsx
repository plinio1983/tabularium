import {AccountingYearProvider} from '@/components/AccountingYear';
import {accountingYear} from '@/lib/accounting-year';
import {yearMonthInTimeZone} from '@/lib/company-time';
import {NextIntlClientProvider} from 'next-intl';
import {getLocale, getMessages, getTimeZone} from 'next-intl/server';
import './globals.scss';
import ExportDataModal from '@/components/ExportDataModal';
import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import ShellChrome from '@/components/ShellChrome';
import ClickableDesktopRows from '@/components/ClickableDesktopRows';
import MenuDismissController from '@/components/MenuDismissController';
import UploadFeedback from '@/components/UploadFeedback';
import NavigationProgress from '@/components/NavigationProgress';
import MobilePageTransition from '@/components/MobilePageTransition';
import {CompanyTimeZoneProvider} from '@/components/CompanyTimeZoneProvider';
import {getLayoutSession} from '@/i18n/session';

export const metadata: Metadata = {
  title: 'Tabularium',
  description: 'Gestionale interno per entrate, spese, fornitori e report mensili',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icons/icon-192.png?v=20260824', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png?v=20260824', sizes: '512x512', type: 'image/png' }
    ],
    apple: [{ url: '/icons/apple-touch-icon.png?v=20260824', sizes: '180x180', type: 'image/png' }]
  }
};

export const viewport: Viewport = {
  themeColor: '#0b2f66'
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [current, locale, messages, timeZone] = await Promise.all([
    getLayoutSession(), getLocale(), getMessages(), getTimeZone(),
  ]);
  const restricted = current?.membership?.accessProfileId != null;
  const yearState = current?.company && current.membership ? {
    companyId: current.company.id,
    year: accountingYear({company: current.company, membership: current.membership}),
    today: yearMonthInTimeZone(current.company.timeZone)
  } : null;
  let style = current?.user.name ? 'app-content fixed' : 'app-content ' ;
  return <html lang={locale} suppressHydrationWarning><head>
    <script dangerouslySetInnerHTML={{__html: "document.documentElement.dataset.uiScripted = 'true';"}}/>
  </head><body>
    <NextIntlClientProvider locale={locale} timeZone={timeZone} messages={{common: messages.common, navigation: messages.navigation, analytics: messages.analytics, records: messages.records, settings: messages.settings, tracking: messages.tracking}}>
    <CompanyTimeZoneProvider timeZone={timeZone}>
    <AccountingYearProvider value={yearState}>
    <main className="shell">
    <MenuDismissController/>
    {!restricted && <ExportDataModal/>}
    <UploadFeedback />
    <Suspense fallback={null}><NavigationProgress /></Suspense>
    <Suspense fallback={null}><MobilePageTransition /></Suspense>
    {restricted ? <nav className="access-nav" aria-label={messages.navigation.personalArea}>
      <a href="/area">▦ {messages.navigation.area}</a><a href="/account/workspace">{messages.navigation.workspace}</a><a href="/settings/account">{messages.navigation.account}</a>
      <form method="post" action="/logout"><button type="submit">{messages.navigation.signOut}</button></form>
    </nav> : <ShellChrome slot="header" workspaceName={current?.workspace?.name} userName={current?.user.name} />}
    <ClickableDesktopRows />

    <script dangerouslySetInnerHTML={{ __html: `
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.getRegistrations()
            .then(function (registrations) {
              return Promise.all(registrations.map(function (registration) {
                return registration.unregister();
              }));
            })
            .catch(function () {});
        });
      }
      if ('caches' in window) {
        caches.keys()
          .then(function (keys) {
            return Promise.all(keys.filter(function (key) {
              return key.indexOf('tabularium-') === 0;
            }).map(function (key) {
              return caches.delete(key);
            }));
          })
          .catch(function () {});
      }
    ` }} />
      <div className={style}>{children}{/* dms-root-suspense-boundary */}</div>
    {!restricted && <ShellChrome slot="footer" />}
    </main>
    </AccountingYearProvider>
    <div id="feedback-stack"/>
    </CompanyTimeZoneProvider>
    </NextIntlClientProvider>
  </body></html>;
}
