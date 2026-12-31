import {getTranslations, getLocale} from 'next-intl/server';
import {allows} from '@/lib/access-profile';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {prisma} from '@/lib/prisma';
import {requireWorkspace, hasWorkspaceRole, workspaceOperationalRoles} from '@/lib/auth';
import {calendarDateInput} from '@/lib/company-time';
import {formatCompactDate} from '@/lib/date-format';
import {detailBackHref} from '@/lib/detail-navigation';
import {sixMonthsAgo} from '@/lib/product-tracking';
import DetailBackButton from '@/components/DetailBackButton';
import DetailActionsBar from '@/components/DetailActionsBar';
import CopyValueButton from '@/components/CopyValueButton';
import ProductTrackingEditor from '@/components/ProductTrackingEditor';
import ProductTrackingDelete from '@/components/ProductTrackingDelete';
import ProductTrackingDocuments from '@/components/ProductTrackingDocuments';
import ProductTrackingInvoices from '@/components/ProductTrackingInvoices';
import ProductTrackingStatus from '@/components/ProductTrackingStatus';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';

export default async function Page({params, searchParams}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('tracking');
    const locale = await getLocale();
    const current = await requireWorkspace('/product-trackings');
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id <= 0) notFound();
    const record = await prisma.productTracking.findFirst({
        where: {
            id,
            workspaceId: current.workspace.id,
            companyId: current.company.id
        }, include: {supplier: {select: {id: true, businessName: true, alias: true}}, attachments: {orderBy: {createdAt: 'asc'}}}
    });
    if (!record) notFound();
    const query = await searchParams;
    const rawReturnTo = Array.isArray(query.returnTo) ? query.returnTo[0] : query.returnTo;
    const candidate = detailBackHref(rawReturnTo, `/product-trackings/${id}`, '/product-trackings');
    const returnTo = candidate.split('?')[0] === '/product-trackings' ? candidate : '/product-trackings';
    const detailHref = `/product-trackings/${id}?returnTo=${encodeURIComponent(returnTo)}`;
    const canEdit = current.membership.accessProfileId != null ? allows(current.membership, 'trackingEdit') : hasWorkspaceRole(current.membership.role, workspaceOperationalRoles);
    const canDelete = current.membership.accessProfileId != null ? allows(current.membership, 'trackingDelete') : hasWorkspaceRole(current.membership.role, workspaceOperationalRoles);
    const editor = {
        ...record,
        entryDate: calendarDateInput(record.entryDate),
        attachments: record.attachments.map(a => ({
            ...a,
            invoiceDate: calendarDateInput(a.invoiceDate),
            documentDate: calendarDateInput(a.documentDate)
        }))
    };
    return <div className="grid record-detail-page party-detail-page product-tracking-detail-page">
        <ActionFeedbackBanner searchParams={query} savedMessages={{updated: tr('trackingRecordUpdated')}}
                              errorMessages={{}}/>
        <div className="record-detail-shell">
            <article className="record-detail-document party-detail-document record-tracking">
            <div className="record-detail-action-row record-detail-responsive-actions hidden-sm-up">
                <div className="left-side"><DetailBackButton href={returnTo}/></div>
                {(canEdit || canDelete) && <div className="right-side"><DetailActionsBar primary={<>
                    {canEdit && <ProductTrackingEditor record={editor} returnTo={detailHref} className="btn btn-lg btn-option"/>}
                    {canDelete && <ProductTrackingDelete id={id} returnTo={returnTo}
                                           className="btn btn-lg btn-option detail-actions-delete"/>}
                </>}/></div>}
            </div>
                <div className="record-detail-action-row record-detail-responsive-actions hidden-sm-down">
                    <div className="left-side"><DetailBackButton href={returnTo}/></div>
                    {(canEdit || canDelete) && <div className="right-side"><DetailActionsBar primary={<>
                        {canEdit && <ProductTrackingEditor record={editor} returnTo={detailHref} className="btn btn-lg btn-option"/>}
                        {canDelete && <ProductTrackingDelete id={id} returnTo={returnTo}
                                               className="btn btn-lg btn-option detail-actions-delete"/>}
                    </>}/></div>}
                </div>
                <section className="record-detail-hero">
                    <div className="record-detail-title-block">
                        <p className="record-detail-kicker">{tr('trackingRecord')}{record.id}
                            <strong className={`badge color-badge ${record.inStock ? 'tone-yes' : 'tone-muted'}`}>{record.inStock ? 'In stock' : 'Out of stock'}</strong>
                        </p>
                        <div className="record-detail-title-main">
                            <h1>{record.name}</h1>
                            <div className="record-detail-meta-line">
                                <span>{tr('batch')} {record.batch} · {record.batchYear}</span>
                                {/*{record.alias && <span>{record.alias}</span>}*/}
                            </div>
                        </div>
                        <ProductTrackingStatus record={record} cutoff={sixMonthsAgo(current.company.timeZone)}/>
                    </div>
                </section>
                <section className="record-detail-section">
                    <div className="record-detail-section-heading">
                        <div>
                            <h2>{tr('productDetails')}</h2><p>{tr('productIdentificationAndArrivalDate')}</p>
                        </div>
                    </div>
                    <div className="record-detail-status-strip party-detail-info-strip">
                        <div className="copyable-detail-field">
                            <span>{tr('reference')}</span><strong>{record.name}</strong><CopyValueButton value={record.name}/>
                        </div>
                        <div className="copyable-detail-field">
                            <span>{tr('batch2')}</span><strong>{record.batch}</strong><CopyValueButton value={record.batch}/>
                        </div>
                        <div className="copyable-detail-field">
                            <span>{tr('year')}</span><strong>{record.batchYear}</strong>
                        </div>
                        <div className="copyable-detail-field">
                            <span>{tr('name')}</span><strong>{record.alias || '—'}</strong><CopyValueButton
                            value={record.alias ?? ''}/></div>
                        <div>
                            <span>{tr('arrivalDate')}</span><strong>{record.entryDate ? formatCompactDate(calendarDateInput(record.entryDate), locale) : '—'}</strong>
                        </div>
                        <div><span>{tr('supplier')}</span><strong>{record.supplier ? current.membership.accessProfileId != null ? record.supplier.businessName : <Link href={`/suppliers/${record.supplier.id}?returnTo=${encodeURIComponent(detailHref)}`}>{record.supplier.businessName}</Link> : '—'}</strong></div>
                        <div className="record-detail-availability"><span>{tr('availability')}</span>
                            <div><span className={`badge color-badge ${record.inStock ? 'tone-yes' : 'tone-muted'}`}>{record.inStock ? 'In stock' : 'Out of stock'}</span></div>
                        </div>
                    </div>
                </section>
                <ProductTrackingDocuments trackingId={id} readOnly={!canEdit}
                                          addDocumentTrigger={canEdit && <ProductTrackingEditor record={editor}
                                                                                     returnTo={detailHref}
                                                                                     initialMobileStep={2}
                                                                                     managementStep={2}
                                                                                     triggerLabel={tr('manageDocuments')}
                                                                                     className="btn btn-lg btn-default"/>}
                                          initialDocuments={record.attachments.filter(a => a.kind === 'TRACKING').map(a => ({
                                              id: a.id,
                                              originalName: a.originalName,
                                              documentDate: calendarDateInput(a.documentDate),
                                              sizeBytes: a.sizeBytes
                                          }))}/>
                <ProductTrackingInvoices trackingId={id}
                                         addInvoiceTrigger={canEdit && <ProductTrackingEditor record={editor} returnTo={detailHref}
                                                                                   initialMobileStep={3}
                                                                                   managementStep={3}
                                                                                   triggerLabel={tr('manageInvoices')}
                                                                                   className="btn btn-lg btn-default"/>}
                                         readOnly={!canEdit}
                                         initialInvoices={record.attachments.filter(a => a.kind === 'INVOICE').map(a => ({
                                             id: a.id,
                                             originalName: a.originalName,
                                             invoiceDate: calendarDateInput(a.invoiceDate),
                                             sizeBytes: a.sizeBytes
                                         }))}/>
            </article>
        </div>
    </div>;
}
