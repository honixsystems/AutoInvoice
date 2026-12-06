// Construction des données d'une facture pour les modèles Typst (aperçu, PDF, exports).
import type { Facture, FactureType } from '~/types/facture/common'
import type { AppSettings, CompanySettings, VATSettings } from '~/types/settings'
import type { TemplateBase } from '~/types/typst/common'
import { computeTotals, roundAmount, type InvoiceTotals } from './invoice-totals'
import type { ELineInput } from './einvoice'
import type { FactureVente } from '~/types/facture/vente'
import type { FactureTransport } from '~/types/facture/transport'
import { garageItemAmount, type FactureGarage } from '~/types/facture/garage'

const DEFAULT_VAT: VATSettings = { vatRate: 20, displayVAT: true, priceMode: 'ttc' }

/** Réglages de TVA du type de facture. */
export function invoiceVatSettings(type: FactureType, appSettings: AppSettings | null | undefined): VATSettings {
  const settings = type === 'vente' ? appSettings?.venteSettings
    : type === 'transport' ? appSettings?.transportSettings
      : appSettings?.garageSettings
  return { ...DEFAULT_VAT, ...settings?.vat }
}

export function invoiceTotals(facture: Facture, appSettings: AppSettings | null | undefined): InvoiceTotals {
  const vat = invoiceVatSettings(facture.type, appSettings)
  return computeTotals({
    lines: facture.totalsLines(Number(vat.vatRate) || 0),
    displayVat: vat.displayVAT,
    priceMode: vat.priceMode ?? 'ttc',
    deposit: facture.depositAmount()
  })
}

export interface InvoiceDocument {
  template: FactureType
  data: TemplateBase & Record<string, unknown>
  totals: InvoiceTotals
}

export function buildInvoiceDocument(facture: Facture, company: CompanySettings, appSettings: AppSettings | null | undefined): InvoiceDocument {
  const totals = invoiceTotals(facture, appSettings)
  const base = facture.toTypst(company, { style: appSettings?.invoiceStyle ?? 'classique' })
  return { template: facture.type, data: { ...base, totals }, totals }
}

/** Nom de fichier (sans extension) : facture-2026-0001 ou note-de-credit-2026-0001 */
export function invoiceFileName(facture: Facture): string {
  const number = (facture.id_comptable || facture.id).replace(/[^\w.-]+/g, '_')
  return `${facture.cancelled === 1 ? 'note-de-credit' : 'facture'}-${number}`
}

/** Lignes d'une facture pour la facture électronique (Peppol / Factur-X). */
export function einvoiceLines(facture: Facture, defaultVatRate: number): ELineInput[] {
  if (facture.type === 'vente') {
    const v = facture as FactureVente
    const details = [v.vehicle_chassis && `VIN ${v.vehicle_chassis}`, v.vehicle_mileage && `${v.vehicle_mileage} km`].filter(Boolean).join(', ')
    return [{
      name: [v.vehicle_brand, v.vehicle_model].filter(Boolean).join(' ') || 'Véhicule',
      description: details || undefined,
      quantity: 1,
      unitCode: 'C62',
      unitPrice: v.vehicle_price || 0,
      amount: v.vehicle_price || 0,
      vatRate: defaultVatRate
    }]
  }
  if (facture.type === 'transport') {
    const t = facture as FactureTransport
    const lines: ELineInput[] = [{
      name: `Transport ${t.departure_location} - ${t.arrival_location}`.trim(),
      quantity: t.distance || 0,
      unitCode: 'KMT',
      unitPrice: t.price_per_km || 0,
      amount: roundAmount((t.distance || 0) * (t.price_per_km || 0)),
      vatRate: defaultVatRate
    }]
    if (t.pickup_price) {
      lines.push({ name: 'Prise en charge', quantity: 1, unitCode: 'C62', unitPrice: t.pickup_price, amount: t.pickup_price, vatRate: defaultVatRate })
    }
    return lines
  }
  return (facture as FactureGarage).items.map(item => ({
    name: item.description,
    quantity: item.quantity,
    unitCode: item.unit === 'h' ? 'HUR' : 'C62',
    unitPrice: item.unit_price,
    amount: garageItemAmount(item),
    vatRate: item.vat_rate
  }))
}
