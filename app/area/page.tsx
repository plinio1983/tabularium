import {getTranslations} from 'next-intl/server';
import {yearMonthInTimeZone} from '@/lib/company-time';
import {redirect} from 'next/navigation';
import {requireWorkspace} from '@/lib/auth';
import {allows,grants,grantKeys,requiresView} from '@/lib/access-profile';

export default async function Area() {
  const tr = await getTranslations('settings');
  const titles: Record<string, string> = {
    categoriesView: tr('expenseCategories'), channelsView: tr('salesChannels'),
    paymentsView: tr('paymentsAndIncomingPayments'), authoritiesView: tr('taxAuthorities'),
    tracking: tr('productTracking'), register: tr('cashRegister'),
    receiptViewOwn: tr('areaReceipts'), receiptViewOthers: tr('areaReceipts')
  };
  const actionLabel = (key: string) => {
    if (key === 'registerSettings') return tr('areaSettings');
    if (key.endsWith('Create')) return tr('areaAdd');
    if (key.endsWith('Edit')) return tr('editReceipt');
    if (key.endsWith('Delete')) return tr('deleteReceipt');
    if (key.endsWith('Archive')) return tr('areaArchive');
    return tr('viewReceipt');
  };
  const {membership,company,companies} = await requireWorkspace('/area');
  if (!membership.accessProfileId) redirect('/');
  const links = grantKeys.filter(key=>!requiresView[key] && allows(membership,key)
    && !(key==='receiptViewOthers' && allows(membership,'receiptViewOwn')));
  return <div className="grid access-area">
    <section className="card">
      <h2>{company.name}</h2>
      <p className="muted">{membership.workspace.name} · {membership.accessProfile?.name}</p>
      {companies.length > 1 && <form action="/api/companies/switch" method="post" className="actions-row">
        <input type="hidden" name="returnTo" value="/area"/>
        <select aria-label={tr('areaCompany')} name="companyId" defaultValue={company.id}>
          {companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select><button className="btn btn-lg btn-default">{tr('changeCompany')}</button>
      </form>}
    </section>
    <nav className="permissions-grid" aria-label={tr('features')}>
      {links.map(key=><a className="card" key={key} href={key === "vatAdjustments" ? `/months/${yearMonthInTimeZone(company.timeZone).year}/1?mode=vat&period=year` : grants[key][2]}>
        <strong>{titles[key] ?? tr(`grant_${key}`)} →</strong>
        <small>{key==='register' ? tr('createReceiptHelp') : key==='receiptViewOwn' || key==='receiptViewOthers'
          ? grantKeys.filter(k=>k.startsWith('receipt') && allows(membership,k)).map(k=>tr(`grant_${k}`)).join(' · ')
          : grantKeys.some(k=>requiresView[k]===key)
          ? [key,...grantKeys.filter(k=>requiresView[k]===key && allows(membership,k))].map(actionLabel).join(' · ')
          : tr(`help_${key}`)}</small>
      </a>)}
    </nav>
  </div>;
}
