import {z} from 'zod';

const locationFields = {
  street: 'Via o piazza', number: 'Numero civico', postalCode: 'CAP',
  city: 'Comune', province: 'Provincia', country: 'Nazione'
};
export const addressFields = Object.entries(locationFields) as [keyof typeof locationFields, string][];
const locationSchema = z.object({
  label: z.string().trim().max(80),
  street: z.string().trim().max(240),
  number: z.string().trim().max(24),
  postalCode: z.string().trim().max(20),
  city: z.string().trim().max(100),
  province: z.string().trim().max(80),
  country: z.string().trim().max(80)
});
export type CompanyLocation = z.infer<typeof locationSchema>;
export function emptyLocation(label = ''): CompanyLocation {
  return {label, street:'', number:'', postalCode:'', city:'', province:'', country:''};
}

export function formatLocation(site: CompanyLocation) {
  return [[site.street,site.number].filter(Boolean).join(' '),
    [site.postalCode,site.city].filter(Boolean).join(' '), site.province, site.country].filter(Boolean).join(', ');
}

// Keep the single address used by the company settings and PDF in sync with the legal office.
export function companyLocations(company: {address: string | null; locations: unknown}) {
  const saved = z.array(locationSchema).safeParse(company.locations);
  const [legal, ...others] = saved.success ? saved.data : [];
  const address = company.address ?? '';
  const first = legal && formatLocation(legal) === address ? legal : {...emptyLocation(), street: address};
  return [{...first, label: 'Sede legale'}, ...others];
}

const optionalText = (limit: number) => z.string().trim().max(limit).transform(value => value || null);
const email = optionalText(160).refine(value => !value || z.string().email().safeParse(value).success, 'Controlla email e PEC.');
export function websiteUrl(value: string) {
  try {
    const url = new URL(/^[a-z][\w+.-]*:/i.test(value) ? value : 'https://' + value);
    return ['https:', 'http:'].includes(url.protocol) && !url.hostname.includes('%') && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Inserisci il nome breve.').max(100),
  legalName: optionalText(160), vatNumber: optionalText(32), taxCode: optionalText(32),
  pec: email, sdiCode: optionalText(16), email, phone: optionalText(40), mobile: optionalText(40),
  website: optionalText(300).refine(value => !value || websiteUrl(value), 'Controlla il sito web.'),
  locations: z.array(locationSchema).min(1)
}).transform(({locations, ...fields},ctx) => {
  const address = formatLocation(locations[0]);
  if (address.length > 240) ctx.addIssue({code:'custom', path:['locations',0,'street'], message:'La sede legale supera i 240 caratteri.'});
  locations.forEach((site,index) => {
    if (!index || (site.label && formatLocation(site))) return;
    ctx.addIssue({code:'custom', path:['locations',index,site.label ? 'street' : 'label'],
      message:'Inserisci nome e indirizzo della sede aggiuntiva '+index+' oppure rimuovila.'});
  });
  return {...fields, locations, address: address || null};
});

export type CompanyProfile = z.output<typeof profileSchema>;

export function parseCompanyProfile(form: FormData) {
  const locations = form.getAll('site').map((key,index) => ({
    label: index ? form.get('label-'+key) : 'Sede legale',
    ...Object.fromEntries(addressFields.map(([name]) => [name,form.get(name+'-'+key)]))
  }));
  return profileSchema.safeParse({...Object.fromEntries(form), locations});
}
