import {headers} from 'next/headers';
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
import {getCurrentSession} from '@/lib/auth';

export const metadata: Metadata = {
  title: 'Tabularium',
  description: 'Gestionale interno per incassi, spese, fornitori e report mensili',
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
  const admin = (await headers()).get('x-tabularium-area') === 'admin';
  const current = admin ? null : await getCurrentSession();
  const restricted = current?.membership?.accessProfileId != null;
  let style = current?.user.name ? 'app-content fixed' : 'app-content ' ;
  return <html lang="it" suppressHydrationWarning><head>
    <script dangerouslySetInnerHTML={{__html: "document.documentElement.dataset.uiScripted = 'true';"}}/>
  </head><body><main className="shell">
    <CompanyTimeZoneProvider timeZone={current?.company?.timeZone}>
    <MenuDismissController/>
    {!restricted && <ExportDataModal/>}
    <UploadFeedback />
    <Suspense fallback={null}><NavigationProgress /></Suspense>
    <Suspense fallback={null}><MobilePageTransition /></Suspense>
    {restricted ? <nav className="access-nav" aria-label="Area personale">
      <a href="/area">▦ Area</a><a href="/account/workspace">Workspace</a><a href="/settings/account">Account</a>
      <form method="post" action="/logout"><button type="submit">Esci</button></form>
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
    </CompanyTimeZoneProvider>
  </main>
  <div id="feedback-stack"/>
  </body></html>;
}
