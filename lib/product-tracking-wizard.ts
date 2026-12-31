export const trackingWizardSteps = [
  {title: 'product', description: 'productStep'},
  {title: 'trackingFiles', description: 'documentStep'},
  {title: 'invoices', description: 'invoiceStep'},
] as const;

export function normalizeTrackingStep(value: unknown) {
  const step = Number(value);
  return Number.isInteger(step) && step >= 1 && step <= 3 ? step : 1;
}
export function trackingDocumentError(existingCount: number, files: {name: string; size: number}[]) {
  if (existingCount + files.length > 5) return 'Puoi allegare massimo 5 documenti di tracciamento.';
  for (const file of files) {
    if (!file.size) return `Il documento ${file.name} è vuoto.`;
    if (file.size > 10 * 1024 * 1024) return `Il documento ${file.name} supera il limite di 10 MB.`;
    if (!/\.(pdf|jpe?g|png|webp|xml|p7m)$/i.test(file.name)) return `Formato non consentito: ${file.name}.`;
  }
  return '';
}
