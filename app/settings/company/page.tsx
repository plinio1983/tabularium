import {getTranslations} from 'next-intl/server';
import MobileRecordViews, {MobileRecordCloseButton} from '@/components/MobileRecordViews';
import RemovePayment from './RemovePayment';
import {hasWorkspaceRole, requireWorkspace, workspaceManagementRoles} from '@/lib/auth';
import {companyLocations, formatLocation, websiteUrl} from '@/lib/company-profile';
import {methodTitle,methodText} from '@/lib/company-receiving-methods';
import {loadReceivingMethods} from '@/lib/load-receiving-methods';
import {orderPaymentMethods} from '@/lib/workspace-defaults';
import {prisma} from '@/lib/prisma';
import CopyValueButton from '@/components/CopyValueButton';
import ShareCompanyProfile from './ShareCompanyProfile';
import DetailBackButton from '@/components/DetailBackButton';
import CompanyProfileEditor from './CompanyProfileEditor';
import {saveCompanyProfile,saveCompanyPayment} from './actions';

type Item = [label: string, value: string | null, href?: string | null];

function ProfileItems({items}: {items: Item[]}) {
  return <dl>{items.map(([label, value, href], i) => <div key={i}>
    <dt>{label}</dt>
    <dd>
      {!value ? <span className="muted">—</span> : href ? <a href={href}>{value}</a>
        : label.toUpperCase() === 'IBAN' ? <span className="company-iban">{value.replace(/(.{4})(?=.)/g, '$1 ')}</span> : value}
      {value && <CopyValueButton label={label} value={value}/>}
    </dd>
  </div>)}</dl>;
}

export default async function CompanyProfilePage() {
  const tr = await getTranslations('settings');
  const {company, membership} = await requireWorkspace('/settings/company');
  const {id, updatedAt, name, legalName, vatNumber, taxCode, pec, sdiCode, phone, mobile, email, website, address} = company;
  const locations = companyLocations(company);
  const canEdit = hasWorkspaceRole(membership.role, workspaceManagementRoles);
  const [methods,available] = await Promise.all([
    loadReceivingMethods(id,company.workspaceId),
    canEdit ? prisma.paymentMethod.findMany({
      where:{workspaceId:company.workspaceId,kind:{in:['INCOME','BOTH']}},
      select:{id:true,name:true,icon:true,kind:true,isIncomeDefault:true,isFallback:true}
    }) : []
  ]);
  const options = orderPaymentMethods(available,'INCOME');
  const sections: {title: string; items: Item[]}[] = [
    {title: tr('companyAndTaxDetails'), items: [
      [tr('businessName'), legalName], [tr('vatNumber'), vatNumber], [tr('taxId'), taxCode],
      [tr('sdiCode'), sdiCode], ['PEC', pec, 'mailto:'+pec]
    ]},
    {title: tr('locationsAndAddresses'), items: locations.map((site,index) => [index ? site.label : tr('registeredOffice'), formatLocation(site)])},
    {title: tr('contactDetails'), items: [
      [tr('phone'), phone, 'tel:'+phone], [tr('mobile'), mobile, 'tel:'+mobile],
      [tr('email'), email, 'mailto:'+email], [tr('website'), website, website && websiteUrl(website)]
    ]},
  ];
  const text = [name, ...sections.map(({items}) =>
    items.filter(([,value]) => value).map(([label,value]) => `${label}: ${value}`).join('\n')
  )].filter(Boolean).join('\n\n');
  return <div className="grid admin-page settings-admin-page company-profile">
    <div className="toolbar-card"><h2>{tr('companyDetails')}</h2><DetailBackButton href="/"/></div>
    <article className="record-detail-document">
      <MobileRecordViews kind="company" title={tr('paymentDetails')} linkLabel={tr('paymentDetails')} count={methods.length} summary={
        <div className="company-summary record-detail-document">
          <header>
            <div><span className="record-detail-kicker">{tr('activeCompany')}</span><h2>{name}</h2></div>
            <CopyValueButton label={tr('shortName2')} value={name}/>
          </header>
          <div className="company-profile-actions">
            <ShareCompanyProfile title={name} text={text} methods={methods}/>
            {canEdit && <div className="company-profile-edit">
              <CompanyProfileEditor key={id} id={id} version={updatedAt.toISOString()} save={saveCompanyProfile}
                profile={{name, legalName, vatNumber, taxCode, pec, sdiCode, phone, mobile, email, website, address, locations}}/>
            </div>}
          </div>
          {sections.map(({title,items}) => <section className="record-detail-section" key={title}>
            <div className="record-detail-section-heading"><h2>{title}</h2></div>
            <ProfileItems items={items}/>
          </section>)}
        </div>
      }>
        <div className="mobile-record-list-header">
          <h2>{tr('paymentDetails')}</h2>
          <MobileRecordCloseButton/>
        </div>
        <section className="record-detail-section">
          <div className="record-detail-section-heading company-payments-heading">
            <h2>{tr('paymentDetails')}</h2>
            {canEdit && <CompanyProfileEditor key={id} id={id} version={updatedAt.toISOString()}
              payments={{item:null,options}} save={saveCompanyPayment}/>}
          </div>
          {methods.length ? methods.map(item => <div key={item.position} className="company-method-card">
            <div className="company-method-heading">
              <h3>{methodTitle(item)}</h3>
              <div className="company-method-actions" role="group" aria-label={methodTitle(item)}>
                <ShareCompanyProfile title={methodTitle(item)} text={name+'\n\n'+methodText(item)} single/>
                {canEdit && <>
                  <CompanyProfileEditor id={id} version={updatedAt.toISOString()} payments={{item,options}} save={saveCompanyPayment}/>
                  <RemovePayment id={id} version={updatedAt.toISOString()} position={item.position} title={methodTitle(item)}/>
                </>}
              </div>
            </div>
            <ProfileItems items={item.fields.map(field => [field.label,field.value])}/>
            {item.notes && <p>{item.notes}</p>}
          </div>)
            : <p className="muted">{tr('noPaymentMethods')}{canEdit && tr('selectAddToCreateOne')}</p>}
        </section>
      </MobileRecordViews>
    </article>
  </div>;
}
