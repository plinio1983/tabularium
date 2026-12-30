import {yearMonthInTimeZone} from '@/lib/company-time';
import {redirect} from 'next/navigation';
import {requireWorkspace} from '@/lib/auth';
import {allows,grants,grantKeys,requiresView} from '@/lib/access-profile';

const titles:Record<string,string> = {categoriesView:'Categorie di spesa',channelsView:'Canali di vendita',paymentsView:'Pagamento e accredito',authoritiesView:'Enti fiscali',tracking:'Tracking prodotti',register:'Registratore di cassa',receiptViewOwn:'Scontrini',receiptViewOthers:'Scontrini'};

export default async function Area() {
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
        <select aria-label="Società" name="companyId" defaultValue={company.id}>
          {companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select><button className="btn btn-lg btn-default">Cambia società</button>
      </form>}
    </section>
    <nav className="permissions-grid" aria-label="Funzioni disponibili">
      {links.map(key=><a className="card" key={key} href={key === "vatAdjustments" ? `/months/${yearMonthInTimeZone(company.timeZone).year}/1?mode=vat&period=year` : grants[key][2]}>
        <strong>{titles[key] ?? grants[key][0]} →</strong>
        <small>{key==='register' ? 'Inserisci un nuovo scontrino.' : key==='receiptViewOwn' || key==='receiptViewOthers'
          ? grantKeys.filter(k=>k.startsWith('receipt') && allows(membership,k)).map(k=>grants[k][0]).join(' · ')
          : grantKeys.some(k=>requiresView[k]===key)
          ? [key,...grantKeys.filter(k=>requiresView[k]===key && allows(membership,k))].map(k=>grants[k][0].split(' ')[0]).join(' · ')
          : grants[key][1]}</small>
      </a>)}
    </nav>
  </div>;
}
