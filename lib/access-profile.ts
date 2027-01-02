// Only explicit grants are available to restricted workspace members.
export const grants = {
  vatAdjustments: ['Gestione rettifiche IVA', 'Consulta il prospetto IVA e gestisci le riconciliazioni trimestrali delle società assegnate.', '/months/iva'],
  register: ['Inserimento scontrini', 'Registra nuovi scontrini senza accesso automatico allo storico.', '/incomes/cash-register'],
  receiptViewOwn: ['Visualizzazione scontrini propri', 'Consulta gli scontrini inseriti dal tuo account.', '/area/receipts'],
  receiptEditOwn: ['Modifica scontrini propri', 'Correggi gli scontrini inseriti dal tuo account.', '/area/receipts'],
  receiptDeleteOwn: ['Rimozione scontrini propri', 'Elimina dopo conferma gli scontrini inseriti dal tuo account.', '/area/receipts'],
  receiptViewOthers: ['Visualizzazione scontrini altrui', 'Include gli scontrini del proprietario, degli amministratori e quelli senza autore noto.', '/area/receipts'],
  receiptEditOthers: ['Modifica scontrini altrui', 'Correggi anche gli scontrini del proprietario e quelli senza autore noto.', '/area/receipts'],
  receiptDeleteOthers: ['Rimozione scontrini altrui', 'Elimina dopo conferma anche gli scontrini del proprietario e quelli senza autore noto.', '/area/receipts'],
  tracking: ['Visualizzazione prodotti', 'Consulta lotti, documenti e fatture e scarica gli allegati.', '/product-trackings'],
  trackingCreate: ['Inserimento prodotti', 'Crea tracciature con documenti e fatture e cerca i fornitori.', '/product-trackings'],
  trackingEdit: ['Modifica prodotti', 'Modifica i lotti e i fornitori associati. Include aggiunta, modifica e rimozione di documenti e fatture.', '/product-trackings'],
  trackingDelete: ['Rimozione prodotti', 'Elimina una o più tracciature con tutti i documenti e le fatture collegati.', '/product-trackings'],
  expenses: ['Spese', 'Consulta le spese, inclusi gli stipendi.', '/area/expenses'],
  incomes: ['Entrate', 'Consulta le entrate diverse dagli scontrini.', '/area/incomes'],
  recurringExpenses: ['Spese ricorrenti', 'Consulta le regole e gli importi delle spese.', '/area/recurringExpenses'],
  recurringIncomes: ['Entrate ricorrenti', 'Consulta le regole e gli importi delle entrate.', '/area/recurringIncomes'],
  clients: ['Clienti', 'Consulta i nominativi del workspace.', '/area/clients'],
  suppliers: ['Fornitori', 'Consulta i nominativi del workspace.', '/area/suppliers'],
  categoriesView: ['Visualizzazione categorie di spesa', 'Consulta i dati del workspace.', '/settings/categories/expenses'],
  categoriesCreate: ['Inserimento categorie di spesa', 'Aggiungi nuove voci al workspace.', '/settings/categories/expenses'],
  categoriesEdit: ['Modifica categorie di spesa', 'Modifica le categorie e la categoria per la liquidazione IVA.', '/settings/categories/expenses'],
  categoriesDelete: ['Rimozione categorie di spesa', 'Rimuovi le voci non protette e non utilizzate.', '/settings/categories/expenses'],
  channelsView: ['Visualizzazione canali di vendita', 'Consulta i dati del workspace.', '/settings/categories/incomes'],
  channelsCreate: ['Inserimento canali di vendita', 'Aggiungi nuove voci al workspace.', '/settings/categories/incomes'],
  channelsEdit: ['Modifica canali di vendita', 'Modifica i canali e il canale predefinito della cassa.', '/settings/categories/incomes'],
  channelsDelete: ['Rimozione canali di vendita', 'Rimuovi le voci non protette e non utilizzate.', '/settings/categories/incomes'],
  paymentsView: ['Visualizzazione banche e metodi', 'Consulta i dati del workspace.', '/settings/payment-credit'],
  paymentsCreate: ['Inserimento banche e metodi', 'Aggiungi nuove voci al workspace.', '/settings/payment-credit'],
  paymentsEdit: ['Modifica banche e metodi', 'Modifica banche, metodi e valori predefiniti.', '/settings/payment-credit'],
  paymentsDelete: ['Rimozione banche e metodi', 'Rimuovi le voci non protette e non utilizzate.', '/settings/payment-credit'],
  registerSettings: ['Configurazione cassa', 'Abilita i metodi, scegli il pagamento rapido e configura gli accrediti.', '/settings/payment-credit'],
  authoritiesView: ['Visualizzazione enti fiscali', 'Consulta i dati del workspace.', '/settings/tax-authorities'],
  authoritiesCreate: ['Inserimento enti fiscali', 'Aggiungi nuove voci al workspace.', '/settings/tax-authorities'],
  authoritiesEdit: ['Modifica enti fiscali', 'Aggiorna i dati degli enti fiscali.', '/settings/tax-authorities'],
  authoritiesDelete: ['Rimozione enti fiscali', 'Rimuovi gli enti personalizzati non utilizzati.', '/settings/tax-authorities'],
  authoritiesArchive: ['Archiviazione e ripristino enti fiscali', 'Disattiva o riattiva gli enti senza eliminarli.', '/settings/tax-authorities'],
} as const;
export type Grant = keyof typeof grants;
export const grantKeys = Object.keys(grants) as Grant[];
export type AccessMember = {
  workspaceId:number; accessProfileId?:number|null;
  accessProfile?: {workspaceId:number; permissions:string[]}|null;
};
export const receiptOperations = {
  receipts:['receiptViewOwn','receiptViewOthers'],
  receiptEdit:['receiptEditOwn','receiptEditOthers'],
  receiptDelete:['receiptDeleteOwn','receiptDeleteOthers']
} satisfies Record<string, [Grant,Grant]>;
export type ReceiptOperation = keyof typeof receiptOperations;

// Expand the original all-in-one grants when reading an existing profile.
const legacy: Record<string, Grant[]> = {
  ...receiptOperations,
  trackingManage:['tracking','trackingCreate','trackingEdit','trackingDelete'],
  categories:['categoriesView', 'categoriesCreate', 'categoriesEdit', 'categoriesDelete'],
  channels:['channelsView', 'channelsCreate', 'channelsEdit', 'channelsDelete'],
  payments:['paymentsView', 'paymentsCreate', 'paymentsEdit', 'paymentsDelete', 'registerSettings'],
  authorities:['authoritiesView', 'authoritiesCreate', 'authoritiesEdit', 'authoritiesArchive'],
};
export const requiresView: Partial<Record<Grant,Grant>> = {
  trackingCreate:'tracking', trackingEdit:'tracking', trackingDelete:'tracking',
  receiptEditOwn:'receiptViewOwn', receiptDeleteOwn:'receiptViewOwn',
  receiptEditOthers:'receiptViewOthers', receiptDeleteOthers:'receiptViewOthers',
  categoriesCreate:'categoriesView',
  categoriesEdit:'categoriesView',
  categoriesDelete:'categoriesView',
  channelsCreate:'channelsView',
  channelsEdit:'channelsView',
  channelsDelete:'channelsView',
  paymentsCreate:'paymentsView',
  paymentsEdit:'paymentsView',
  paymentsDelete:'paymentsView',
  registerSettings:'paymentsView',
  authoritiesCreate:'authoritiesView',
  authoritiesEdit:'authoritiesView',
  authoritiesDelete:'authoritiesView',
  authoritiesArchive:'authoritiesView'
};
export function effectiveGrants(stored:readonly string[]):Grant[] {
  const keys = new Set(stored);
  for (const [old,values] of Object.entries(legacy)) {
    if (keys.has(old)) for (const key of values) keys.add(key);
  }
  for (const key of grantKeys) {
    const view=requiresView[key];
    if (view && keys.has(key)) keys.add(view);
  }
  return grantKeys.filter(key=>keys.has(key));
}
export function allows(member: AccessMember, grant?: Grant | ReceiptOperation | 'trackingManage' | 'trackingSupplierLookup') {
  const profile = member.accessProfile;
  if (!grant || !profile || profile.workspaceId !== member.workspaceId) return false;
  const keys=effectiveGrants(profile.permissions);
  if (grant==='trackingSupplierLookup') return keys.includes('trackingCreate') || keys.includes('trackingEdit');
  if (grant==='trackingManage') return profile.permissions.includes(grant);
  if (grant==='receipts' || grant==='receiptEdit' || grant==='receiptDelete') {
    return receiptOperations[grant].some(key=>keys.includes(key));
  }
  return keys.includes(grant);
}
export function allowedPage(member:AccessMember, path:string) {
  if (path === '/area') return true;
  return grantKeys.some(key => grants[key][2] === path && allows(member,key)) ||
    (path === '/product-trackings/new' && allows(member,'trackingCreate'));
}

export function settingsRights(member:AccessMember, section:'categories'|'channels'|'payments'|'authorities') {
  // Called only after requireWorkspaceRole has checked the page and the management role.
  const can=(grant:Grant)=>member.accessProfileId==null || allows(member,grant);
  return {
    create:can(`${section}Create`),
    edit:can(`${section}Edit`),
    remove:can(`${section}Delete`),
    archive:section==='authorities' && can('authoritiesArchive')
  };
}
export type SettingsRights = ReturnType<typeof settingsRights>;

// Bind authorship to the authenticated user and filter before pagination or mutation.
export function receiptScope(current:{membership:AccessMember; user:{id:number}}, operation:ReceiptOperation) {
  const {membership,user}=current;
  if (membership.accessProfileId==null) return {};
  const [own,others]=receiptOperations[operation];
  if (allows(membership,own)) return allows(membership,others) ? {} : {receiptCreatorId:user.id};
  if (allows(membership,others)) return {OR:[{receiptCreatorId:{not:user.id}},{receiptCreatorId:null}]};
  return {OR:[]}; // Prisma matches no rows for an empty OR.
}
