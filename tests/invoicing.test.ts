// Tests des calculs de facturation (sans dépendance) : pnpm test
// La validation complète des XML avec les schematrons officiels EN 16931 / Peppol est décrite
// dans le README (section Développement).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeTotals } from '../app/utils/invoice-totals.ts'
import { nextInvoiceNumber } from '../app/utils/numbering.ts'
import {
  isValidBelgianEnterpriseNumber, normalizeVat, parseAddress, peppolBlockers, prepareEInvoice, toFacturxCii, toPeppolUbl
} from '../app/utils/einvoice.ts'

test('TVA comprise (TTC) : le total à payer reste le montant saisi', () => {
  const t = computeTotals({ lines: [{ amount: 12500, vatRate: 21 }], displayVat: true, priceMode: 'ttc', deposit: 1000 })
  assert.deepEqual(t.vatLines, [{ rate: 21, base: 10330.58, amount: 2169.42 }])
  assert.equal(t.totalInclVat, 12500)
  assert.equal(t.due, 11500)
})

test('Hors TVA (HT) : la TVA s\'ajoute au montant saisi', () => {
  const t = computeTotals({ lines: [{ amount: 1000, vatRate: 21 }], displayVat: true, priceMode: 'ht' })
  assert.equal(t.totalVat, 210)
  assert.equal(t.totalInclVat, 1210)
})

test('Plusieurs taux de TVA, regroupés du plus élevé au plus bas', () => {
  const t = computeTotals({ lines: [{ amount: 100, vatRate: 6 }, { amount: 200, vatRate: 21 }, { amount: 50, vatRate: 21 }], displayVat: true, priceMode: 'ht' })
  assert.deepEqual(t.vatLines.map(v => [v.rate, v.base, v.amount]), [[21, 250, 52.5], [6, 100, 6]])
  assert.equal(t.totalInclVat, 408.5)
})

test('Sans TVA : pas de ventilation, acompte nul ignoré', () => {
  const t = computeTotals({ lines: [{ amount: 166.39999999999998, vatRate: 21 }], displayVat: false, priceMode: 'ttc', deposit: 0 })
  assert.equal(t.totalInclVat, 166.4)
  assert.equal(t.deposit, null)
  assert.equal(t.vatLines.length, 0)
})

test('Numérotation : format historique, par année et continu', () => {
  const date = new Date(2026, 11, 6)
  assert.equal(nextInvoiceNumber({ format: 'daily', prefix: '', digits: 4, startAt: 1 }, date, ['06122026-001']), '06122026-002')
  assert.equal(nextInvoiceNumber({ format: 'yearly', prefix: 'F', digits: 4, startAt: 1 }, date, ['F2026-0007', 'F2025-0099']), 'F2026-0008')
  assert.equal(nextInvoiceNumber({ format: 'yearly', prefix: 'F', digits: 4, startAt: 120 }, date, []), 'F2026-0120')
  assert.equal(nextInvoiceNumber({ format: 'continuous', prefix: 'FA.', digits: 6, startAt: 1 }, date, ['FA.000041', 'FAX000099']), 'FA.000042')
})

test('Numéros de TVA et d\'entreprise belges, adresses', () => {
  assert.equal(normalizeVat('be 0412.345.614'), 'BE0412345614')
  assert.equal(normalizeVat('BE412345614'), 'BE0412345614')
  assert.ok(isValidBelgianEnterpriseNumber('0412345614'))
  assert.ok(!isValidBelgianEnterpriseNumber('0123456789'))
  assert.deepEqual(parseAddress("Rue de l'Exemple 1\n1000 Bruxelles\nBelgique"), { street: "Rue de l'Exemple 1", postalCode: '1000', city: 'Bruxelles' })
})

const sample = (overrides: Record<string, unknown> = {}) => {
  const lines = [
    { name: 'Vidange', quantity: 1, unitCode: 'C62' as const, unitPrice: 89, amount: 89, vatRate: 21 },
    { name: 'Pneus', quantity: 4, unitCode: 'C62' as const, unitPrice: 85.33, amount: 341.32, vatRate: 21 },
    { name: 'Nettoyage', quantity: 1, unitCode: 'C62' as const, unitPrice: 40.01, amount: 40.01, vatRate: 6 }
  ]
  return prepareEInvoice({
    number: 'F2026-0003', issueDate: '2026-12-06', creditNote: false,
    seller: { name: 'Garage Exemple', vat: 'BE0412345614', address: 'Rue X 1, 1000 Bruxelles' },
    buyer: { name: 'Client SA', vat: 'BE0876543270', address: 'Avenue Y 2, 4000 Liège' },
    lines, totals: computeTotals({ lines, displayVat: true, priceMode: 'ttc' }),
    iban: 'BE71 0961 2345 6769', paymentTermsDays: 30, vatExemptionReason: 'Franchise', ...overrides
  })
}

test('Facture électronique TTC : les montants HT des lignes redonnent la base de chaque taux', () => {
  const e = sample()
  for (const vat of e.vat) {
    const sum = e.lines.filter(l => l.rate === vat.rate).reduce((s, l) => s + l.netAmount, 0)
    assert.equal(Math.round(sum * 100) / 100, vat.taxable)
  }
  assert.equal(Math.round((e.taxExclusive + e.taxTotal) * 100) / 100, e.taxInclusive)
  assert.deepEqual(peppolBlockers(e), [])
  assert.equal(e.seller.endpoint?.scheme, '0208')
})

test('Facture électronique : XML Peppol UBL et Factur-X CII', () => {
  const e = sample()
  const ubl = toPeppolUbl(e)
  assert.match(ubl, /<cbc:CustomizationID>urn:cen\.eu:en16931:2017#compliant#urn:fdc:peppol\.eu:2017:poacc:billing:3\.0<\/cbc:CustomizationID>/)
  assert.match(ubl, /<cbc:EndpointID schemeID="0208">0876543270<\/cbc:EndpointID>/)
  assert.match(ubl, /<cbc:PayableAmount currencyID="EUR">470\.33<\/cbc:PayableAmount>/)
  const cii = toFacturxCii(e)
  assert.match(cii, /<ram:ID>urn:cen\.eu:en16931:2017<\/ram:ID>/)
  assert.match(cii, /<ram:DuePayableAmount>470\.33<\/ram:DuePayableAmount>/)
})

test('Note de crédit et client particulier', () => {
  const credit = sample({ creditNote: true })
  assert.equal(credit.typeCode, '381')
  assert.equal(credit.precedingInvoice, 'F2026-0003')
  assert.match(toPeppolUbl(credit), /^<\?xml[^>]*>\n<CreditNote /)
  const consumer = sample({ buyer: { name: 'Jean Particulier', address: 'Rue Z 3, 5000 Namur' } })
  assert.equal(peppolBlockers(consumer).length, 1)
})
