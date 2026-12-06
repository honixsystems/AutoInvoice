// Factures électroniques : Peppol BIS Billing 3.0 (UBL) et Factur-X profil EN 16931 (CII).
// Fonctions pures, sans dépendance, pour pouvoir être validées seules avec les règles
// officielles (schémas XSD et schematrons EN 16931 / Peppol).
import type { InvoiceTotals } from './invoice-totals'

// ---------------------------------------------------------------------------------------
// Données d'entrée (construites par l'app à partir d'une facture)
// ---------------------------------------------------------------------------------------

export interface EPartyInput {
  name: string
  vat?: string
  /** Adresse libre (plusieurs lignes) si l'adresse structurée n'est pas renseignée */
  address?: string
  street?: string
  postalCode?: string
  city?: string
  country?: string
  email?: string
  phone?: string
}

export interface ELineInput {
  name: string
  description?: string
  quantity: number
  /** Code d'unité UN/ECE : C62 (unité), HUR (heure), KMT (kilomètre) */
  unitCode: 'C62' | 'HUR' | 'KMT'
  /** Prix unitaire tel que saisi (HT ou TTC selon totals.priceMode) */
  unitPrice: number
  /** Montant de la ligne tel que saisi */
  amount: number
  vatRate: number
}

export interface EInvoiceInput {
  number: string
  issueDate: string // AAAA-MM-JJ
  creditNote: boolean
  seller: EPartyInput
  buyer: EPartyInput
  lines: ELineInput[]
  totals: InvoiceTotals
  iban?: string
  bic?: string
  paymentTermsDays: number
  vatExemptionReason: string
  note?: string
  /** Nom du PDF joint au XML Peppol */
  pdfFileName?: string
}

// ---------------------------------------------------------------------------------------
// Modèle normalisé
// ---------------------------------------------------------------------------------------

interface EParty {
  name: string
  vat?: string
  /** Numéro d'entreprise belge (BCE), 10 chiffres */
  enterpriseNumber?: string
  endpoint?: { scheme: string, id: string }
  street?: string
  postalCode?: string
  city?: string
  country: string
  email?: string
  phone?: string
}

type VatCategory = 'S' | 'Z' | 'E'

interface ELine {
  id: string
  name: string
  description?: string
  quantity: number
  unitCode: string
  netAmount: number
  netPrice: number
  category: VatCategory
  rate: number
}

interface EVat {
  category: VatCategory
  rate: number
  taxable: number
  tax: number
  exemptionReason?: string
}

export interface EInvoice {
  typeCode: '380' | '381'
  number: string
  issueDate: string
  dueDate: string
  precedingInvoice?: string
  seller: EParty
  buyer: EParty
  lines: ELine[]
  vat: EVat[]
  lineTotal: number
  taxExclusive: number
  taxTotal: number
  taxInclusive: number
  prepaid: number
  payable: number
  iban?: string
  bic?: string
  paymentTerms: string
  note?: string
  pdfFileName?: string
}

// ---------------------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------------------

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100
const amount = (value: number) => round2(value).toFixed(2)
const decimal = (value: number, digits: number) => String(Number(value.toFixed(digits)))
const escapeXml = (value: string) => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

/** "be 0123.456.789" -> "BE0123456789" (et l'ancien format belge à 9 chiffres est complété) */
export function normalizeVat(vat?: string): string | undefined {
  const value = (vat || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!value) return undefined
  if (/^BE\d{9}$/.test(value)) return `BE0${value.slice(2)}`
  return value
}

const vatCountry = (vat?: string) => {
  const prefix = vat?.slice(0, 2)
  if (!prefix || !/^[A-Z]{2}$/.test(prefix)) return undefined
  return prefix === 'EL' ? 'GR' : prefix
}

/** Contrôle du numéro d'entreprise belge (modulo 97). */
export function isValidBelgianEnterpriseNumber(digits: string): boolean {
  if (!/^[01]\d{9}$/.test(digits)) return false
  return 97 - (Number(digits.slice(0, 8)) % 97) === Number(digits.slice(8))
}

// Identifiants Peppol (EAS) dérivés du numéro de TVA
const PEPPOL_VAT_SCHEMES: Record<string, string> = {
  BE: '9925', FR: '9957', DE: '9930', NL: '9944', LU: '9938', IT: '9906', ES: '9920'
}

function peppolEndpoint(vat?: string, enterpriseNumber?: string) {
  if (enterpriseNumber) return { scheme: '0208', id: enterpriseNumber }
  const country = vatCountry(vat)
  const scheme = country && PEPPOL_VAT_SCHEMES[country]
  return scheme && vat ? { scheme, id: vat } : undefined
}

const COUNTRY_NAMES = /^(belgique|belgium|belgi[eë]|belgien|france|frankreich|luxembourg|luxemburg|deutschland|germany|allemagne|nederland|pays-bas|netherlands)$/i

/** Découpe une adresse libre : "Rue X 1, 1000 Bruxelles" -> rue, code postal, ville */
export function parseAddress(text?: string): { street?: string, postalCode?: string, city?: string } {
  const parts = (text || '').split(/\n|,/).map(part => part.trim()).filter(Boolean)
  if (parts.length && COUNTRY_NAMES.test(parts[parts.length - 1]!)) parts.pop()
  for (let i = parts.length - 1; i >= 0; i--) {
    const match = /^(?:[A-Z]{1,2}-)?(\d{4,5})\s+(.+)$/.exec(parts[i]!)
    if (match) {
      return { postalCode: match[1], city: match[2], street: parts.slice(0, i).join(', ') || undefined }
    }
  }
  return { street: parts.join(', ') || undefined }
}

function party(input: EPartyInput, fallbackCountry: string): EParty {
  const vat = normalizeVat(input.vat)
  const parsed = parseAddress(input.address)
  const country = (input.country || vatCountry(vat) || fallbackCountry).toUpperCase()
  const digits = vat?.startsWith('BE') ? vat.slice(2) : undefined
  const enterpriseNumber = digits && isValidBelgianEnterpriseNumber(digits) ? digits : undefined
  return {
    name: input.name.trim(),
    vat,
    enterpriseNumber,
    endpoint: peppolEndpoint(vat, enterpriseNumber),
    street: input.street?.trim() || parsed.street,
    postalCode: input.postalCode?.trim() || parsed.postalCode,
    city: input.city?.trim() || parsed.city,
    country,
    email: input.email?.trim() || undefined,
    phone: input.phone?.trim() || undefined
  }
}

const addDays = (isoDate: string, days: number) => {
  const date = new Date(`${isoDate}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + Math.max(0, Math.round(days || 0)))
  return date.toISOString().slice(0, 10)
}

// ---------------------------------------------------------------------------------------
// Préparation : montants hors TVA, ventilation de la TVA, contrôles
// ---------------------------------------------------------------------------------------

export function prepareEInvoice(input: EInvoiceInput): EInvoice {
  const { totals } = input
  const seller = party(input.seller, 'BE')
  const buyer = party(input.buyer, seller.country)

  const categoryOf = (rate: number): VatCategory => !totals.displayVat ? 'E' : rate > 0 ? 'S' : 'Z'

  // Montant net (HT) de chaque ligne. En mode TTC, la base HT de chaque taux est celle des
  // totaux affichés sur le PDF : l'écart d'arrondi est reporté sur la dernière ligne du taux.
  const nets = input.lines.map(line => {
    if (!totals.displayVat || totals.priceMode === 'ht') return round2(line.amount)
    return round2(line.amount / (1 + line.vatRate / 100))
  })
  if (totals.displayVat && totals.priceMode === 'ttc') {
    for (const vat of totals.vatLines) {
      const indexes = input.lines.map((line, i) => (line.vatRate === vat.rate ? i : -1)).filter(i => i >= 0)
      const sum = indexes.reduce((total, i) => total + nets[i]!, 0)
      const last = indexes[indexes.length - 1]
      if (last !== undefined) nets[last] = round2(nets[last]! + vat.base - sum)
    }
  }

  const lines: ELine[] = input.lines.map((line, i) => {
    const quantity = line.quantity || 1
    const net = nets[i]!
    const exactPrice = !totals.displayVat || totals.priceMode === 'ht'
    return {
      id: String(i + 1),
      name: line.name,
      description: line.description,
      quantity,
      unitCode: line.unitCode,
      netAmount: net,
      // Prix net unitaire : celui saisi s'il est déjà HT, sinon déduit du montant net de la ligne
      netPrice: exactPrice ? line.unitPrice : Number((net / quantity).toFixed(6)),
      category: categoryOf(line.vatRate),
      rate: totals.displayVat ? line.vatRate : 0
    }
  })

  const vat: EVat[] = totals.displayVat
    ? totals.vatLines.map(v => ({ category: categoryOf(v.rate), rate: v.rate, taxable: v.base, tax: v.amount }))
    : [{ category: 'E', rate: 0, taxable: totals.totalExclVat, tax: 0, exemptionReason: input.vatExemptionReason || 'Exonération de TVA' }]

  const lineTotal = round2(lines.reduce((sum, line) => sum + line.netAmount, 0))
  return {
    typeCode: input.creditNote ? '381' : '380',
    number: input.creditNote ? `NC-${input.number}` : input.number,
    issueDate: input.issueDate,
    dueDate: addDays(input.issueDate, input.paymentTermsDays),
    precedingInvoice: input.creditNote ? input.number : undefined,
    seller,
    buyer,
    lines,
    vat,
    lineTotal,
    taxExclusive: lineTotal,
    taxTotal: totals.totalVat,
    taxInclusive: totals.totalInclVat,
    prepaid: input.creditNote ? 0 : totals.deposit ?? 0,
    payable: input.creditNote ? totals.totalInclVat : totals.due,
    iban: input.iban?.replace(/\s/g, '') || undefined,
    bic: input.bic?.replace(/\s/g, '') || undefined,
    paymentTerms: input.creditNote
      ? 'Remboursement'
      : input.paymentTermsDays > 0 ? `Paiement à ${input.paymentTermsDays} jours` : 'Paiement à réception',
    note: input.note?.trim() || undefined,
    pdfFileName: input.pdfFileName
  }
}

/** Raisons pour lesquelles une facture Peppol ne peut pas être produite (vide si tout va bien). */
export function peppolBlockers(invoice: EInvoice): string[] {
  const issues: string[] = []
  if (!invoice.seller.vat) issues.push('le numéro de TVA de votre entreprise est manquant')
  if (!invoice.seller.endpoint) issues.push('le numéro de TVA de votre entreprise ne permet pas de déduire une adresse Peppol')
  if (!invoice.buyer.vat) issues.push('le client n\'a pas de numéro de TVA (particulier : la facture électronique Peppol ne s\'applique pas)')
  else if (!invoice.buyer.endpoint) issues.push('le numéro de TVA du client ne permet pas de déduire une adresse Peppol')
  return issues
}

// ---------------------------------------------------------------------------------------
// Peppol BIS Billing 3.0 (UBL 2.1)
// ---------------------------------------------------------------------------------------

const ublMoney = (tag: string, value: number) => `<cbc:${tag} currencyID="EUR">${amount(value)}</cbc:${tag}>`

function ublParty(p: EParty): string {
  const address = [
    p.street && `<cbc:StreetName>${escapeXml(p.street)}</cbc:StreetName>`,
    p.city && `<cbc:CityName>${escapeXml(p.city)}</cbc:CityName>`,
    p.postalCode && `<cbc:PostalZone>${escapeXml(p.postalCode)}</cbc:PostalZone>`,
    `<cac:Country><cbc:IdentificationCode>${p.country}</cbc:IdentificationCode></cac:Country>`
  ].filter(Boolean).join('')
  const contact = [
    p.phone && `<cbc:Telephone>${escapeXml(p.phone)}</cbc:Telephone>`,
    p.email && `<cbc:ElectronicMail>${escapeXml(p.email)}</cbc:ElectronicMail>`
  ].filter(Boolean).join('')
  return '<cac:Party>'
    + (p.endpoint ? `<cbc:EndpointID schemeID="${p.endpoint.scheme}">${escapeXml(p.endpoint.id)}</cbc:EndpointID>` : '')
    + `<cac:PartyName><cbc:Name>${escapeXml(p.name)}</cbc:Name></cac:PartyName>`
    + `<cac:PostalAddress>${address}</cac:PostalAddress>`
    + (p.vat ? `<cac:PartyTaxScheme><cbc:CompanyID>${p.vat}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : '')
    + `<cac:PartyLegalEntity><cbc:RegistrationName>${escapeXml(p.name)}</cbc:RegistrationName>`
    + (p.enterpriseNumber ? `<cbc:CompanyID schemeID="0208">${p.enterpriseNumber}</cbc:CompanyID>` : '')
    + '</cac:PartyLegalEntity>'
    + (contact ? `<cac:Contact>${contact}</cac:Contact>` : '')
    + '</cac:Party>'
}

const ublTaxCategory = (tag: 'TaxCategory' | 'ClassifiedTaxCategory', category: VatCategory, rate: number, reason?: string) =>
  `<cac:${tag}><cbc:ID>${category}</cbc:ID><cbc:Percent>${decimal(rate, 2)}</cbc:Percent>`
  + (reason ? `<cbc:TaxExemptionReason>${escapeXml(reason)}</cbc:TaxExemptionReason>` : '')
  + `<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:${tag}>`

/**
 * Facture (ou note de crédit) Peppol BIS Billing 3.0. Le PDF est joint en base64 :
 * le texte {{PDF_BASE64}} est remplacé par l'app au moment de l'enregistrement.
 */
export function toPeppolUbl(e: EInvoice): string {
  const credit = e.typeCode === '381'
  const root = credit ? 'CreditNote' : 'Invoice'
  const lineTag = credit ? 'CreditNoteLine' : 'InvoiceLine'
  const quantityTag = credit ? 'CreditedQuantity' : 'InvoicedQuantity'

  const payment = e.iban
    ? '<cac:PaymentMeans><cbc:PaymentMeansCode>58</cbc:PaymentMeansCode>'
      + `<cbc:PaymentID>${escapeXml(e.number)}</cbc:PaymentID>`
      + `<cac:PayeeFinancialAccount><cbc:ID>${e.iban}</cbc:ID><cbc:Name>${escapeXml(e.seller.name)}</cbc:Name>`
      + (e.bic ? `<cac:FinancialInstitutionBranch><cbc:ID>${e.bic}</cbc:ID></cac:FinancialInstitutionBranch>` : '')
      + '</cac:PayeeFinancialAccount></cac:PaymentMeans>'
    : ''

  const lines = e.lines.map(line => `<cac:${lineTag}>`
    + `<cbc:ID>${line.id}</cbc:ID>`
    + `<cbc:${quantityTag} unitCode="${line.unitCode}">${decimal(line.quantity, 4)}</cbc:${quantityTag}>`
    + ublMoney('LineExtensionAmount', line.netAmount)
    + '<cac:Item>'
    + (line.description ? `<cbc:Description>${escapeXml(line.description)}</cbc:Description>` : '')
    + `<cbc:Name>${escapeXml(line.name)}</cbc:Name>`
    + ublTaxCategory('ClassifiedTaxCategory', line.category, line.rate)
    + '</cac:Item>'
    + `<cac:Price><cbc:PriceAmount currencyID="EUR">${decimal(line.netPrice, 6)}</cbc:PriceAmount></cac:Price>`
    + `</cac:${lineTag}>`).join('')

  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + `<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" `
    + 'xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" '
    + 'xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">'
    + '<cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>'
    + '<cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>'
    + `<cbc:ID>${escapeXml(e.number)}</cbc:ID>`
    + `<cbc:IssueDate>${e.issueDate}</cbc:IssueDate>`
    + (credit ? '' : `<cbc:DueDate>${e.dueDate}</cbc:DueDate>`)
    + `<cbc:${credit ? 'CreditNoteTypeCode' : 'InvoiceTypeCode'}>${e.typeCode}</cbc:${credit ? 'CreditNoteTypeCode' : 'InvoiceTypeCode'}>`
    + (e.note ? `<cbc:Note>${escapeXml(e.note)}</cbc:Note>` : '')
    + '<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>'
    + `<cbc:BuyerReference>${escapeXml(e.precedingInvoice || e.number)}</cbc:BuyerReference>`
    + (e.precedingInvoice ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${escapeXml(e.precedingInvoice)}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>` : '')
    + (e.pdfFileName
      ? `<cac:AdditionalDocumentReference><cbc:ID>${escapeXml(e.number)}</cbc:ID>`
        + `<cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="application/pdf" filename="${escapeXml(e.pdfFileName)}">{{PDF_BASE64}}</cbc:EmbeddedDocumentBinaryObject></cac:Attachment>`
        + '</cac:AdditionalDocumentReference>'
      : '')
    + `<cac:AccountingSupplierParty>${ublParty(e.seller)}</cac:AccountingSupplierParty>`
    + `<cac:AccountingCustomerParty>${ublParty(e.buyer)}</cac:AccountingCustomerParty>`
    + payment
    + `<cac:PaymentTerms><cbc:Note>${escapeXml(e.paymentTerms)}</cbc:Note></cac:PaymentTerms>`
    + `<cac:TaxTotal>${ublMoney('TaxAmount', e.taxTotal)}`
    + e.vat.map(v => `<cac:TaxSubtotal>${ublMoney('TaxableAmount', v.taxable)}${ublMoney('TaxAmount', v.tax)}${ublTaxCategory('TaxCategory', v.category, v.rate, v.exemptionReason)}</cac:TaxSubtotal>`).join('')
    + '</cac:TaxTotal>'
    + '<cac:LegalMonetaryTotal>'
    + ublMoney('LineExtensionAmount', e.lineTotal)
    + ublMoney('TaxExclusiveAmount', e.taxExclusive)
    + ublMoney('TaxInclusiveAmount', e.taxInclusive)
    + (e.prepaid > 0 ? ublMoney('PrepaidAmount', e.prepaid) : '')
    + ublMoney('PayableAmount', e.payable)
    + '</cac:LegalMonetaryTotal>'
    + lines
    + `</${root}>\n`
}

// ---------------------------------------------------------------------------------------
// Factur-X, profil EN 16931 (UN/CEFACT CII D16B)
// ---------------------------------------------------------------------------------------

const ciiDate = (isoDate: string) => `<udt:DateTimeString format="102">${isoDate.replace(/-/g, '')}</udt:DateTimeString>`

function ciiParty(tag: string, p: EParty): string {
  return `<ram:${tag}>`
    + `<ram:Name>${escapeXml(p.name)}</ram:Name>`
    + (p.enterpriseNumber ? `<ram:SpecifiedLegalOrganization><ram:ID schemeID="0208">${p.enterpriseNumber}</ram:ID></ram:SpecifiedLegalOrganization>` : '')
    + '<ram:PostalTradeAddress>'
    + (p.postalCode ? `<ram:PostcodeCode>${escapeXml(p.postalCode)}</ram:PostcodeCode>` : '')
    + (p.street ? `<ram:LineOne>${escapeXml(p.street)}</ram:LineOne>` : '')
    + (p.city ? `<ram:CityName>${escapeXml(p.city)}</ram:CityName>` : '')
    + `<ram:CountryID>${p.country}</ram:CountryID>`
    + '</ram:PostalTradeAddress>'
    + (p.endpoint ? `<ram:URIUniversalCommunication><ram:URIID schemeID="${p.endpoint.scheme}">${escapeXml(p.endpoint.id)}</ram:URIID></ram:URIUniversalCommunication>` : '')
    + (p.vat ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${p.vat}</ram:ID></ram:SpecifiedTaxRegistration>` : '')
    + `</ram:${tag}>`
}

/** XML Factur-X (profil EN 16931), joint au PDF/A-3 sous le nom factur-x.xml. */
export function toFacturxCii(e: EInvoice): string {
  const lines = e.lines.map(line => '<ram:IncludedSupplyChainTradeLineItem>'
    + `<ram:AssociatedDocumentLineDocument><ram:LineID>${line.id}</ram:LineID></ram:AssociatedDocumentLineDocument>`
    + `<ram:SpecifiedTradeProduct><ram:Name>${escapeXml(line.name)}</ram:Name>`
    + (line.description ? `<ram:Description>${escapeXml(line.description)}</ram:Description>` : '')
    + '</ram:SpecifiedTradeProduct>'
    + `<ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${decimal(line.netPrice, 6)}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>`
    + `<ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${line.unitCode}">${decimal(line.quantity, 4)}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>`
    + '<ram:SpecifiedLineTradeSettlement>'
    + `<ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${line.category}</ram:CategoryCode><ram:RateApplicablePercent>${decimal(line.rate, 2)}</ram:RateApplicablePercent></ram:ApplicableTradeTax>`
    + `<ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${amount(line.netAmount)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation>`
    + '</ram:SpecifiedLineTradeSettlement>'
    + '</ram:IncludedSupplyChainTradeLineItem>').join('')

  const taxes = e.vat.map(v => '<ram:ApplicableTradeTax>'
    + `<ram:CalculatedAmount>${amount(v.tax)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode>`
    + (v.exemptionReason ? `<ram:ExemptionReason>${escapeXml(v.exemptionReason)}</ram:ExemptionReason>` : '')
    + `<ram:BasisAmount>${amount(v.taxable)}</ram:BasisAmount><ram:CategoryCode>${v.category}</ram:CategoryCode>`
    + `<ram:RateApplicablePercent>${decimal(v.rate, 2)}</ram:RateApplicablePercent>`
    + '</ram:ApplicableTradeTax>').join('')

  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" '
    + 'xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" '
    + 'xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" '
    + 'xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">'
    + '<rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>'
    + '<rsm:ExchangedDocument>'
    + `<ram:ID>${escapeXml(e.number)}</ram:ID><ram:TypeCode>${e.typeCode}</ram:TypeCode>`
    + `<ram:IssueDateTime>${ciiDate(e.issueDate)}</ram:IssueDateTime>`
    + (e.note ? `<ram:IncludedNote><ram:Content>${escapeXml(e.note)}</ram:Content></ram:IncludedNote>` : '')
    + '</rsm:ExchangedDocument>'
    + '<rsm:SupplyChainTradeTransaction>'
    + lines
    + '<ram:ApplicableHeaderTradeAgreement>'
    + `<ram:BuyerReference>${escapeXml(e.precedingInvoice || e.number)}</ram:BuyerReference>`
    + ciiParty('SellerTradeParty', e.seller)
    + ciiParty('BuyerTradeParty', e.buyer)
    + '</ram:ApplicableHeaderTradeAgreement>'
    + '<ram:ApplicableHeaderTradeDelivery/>'
    + '<ram:ApplicableHeaderTradeSettlement>'
    + `<ram:PaymentReference>${escapeXml(e.number)}</ram:PaymentReference>`
    + '<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>'
    + (e.iban
      ? '<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode>'
        + `<ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${e.iban}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount>`
        + (e.bic ? `<ram:PayeeSpecifiedCreditorFinancialInstitution><ram:BICID>${e.bic}</ram:BICID></ram:PayeeSpecifiedCreditorFinancialInstitution>` : '')
        + '</ram:SpecifiedTradeSettlementPaymentMeans>'
      : '')
    + taxes
    + `<ram:SpecifiedTradePaymentTerms><ram:Description>${escapeXml(e.paymentTerms)}</ram:Description>`
    + (e.typeCode === '380' ? `<ram:DueDateDateTime>${ciiDate(e.dueDate)}</ram:DueDateDateTime>` : '')
    + '</ram:SpecifiedTradePaymentTerms>'
    + '<ram:SpecifiedTradeSettlementHeaderMonetarySummation>'
    + `<ram:LineTotalAmount>${amount(e.lineTotal)}</ram:LineTotalAmount>`
    + `<ram:TaxBasisTotalAmount>${amount(e.taxExclusive)}</ram:TaxBasisTotalAmount>`
    + `<ram:TaxTotalAmount currencyID="EUR">${amount(e.taxTotal)}</ram:TaxTotalAmount>`
    + `<ram:GrandTotalAmount>${amount(e.taxInclusive)}</ram:GrandTotalAmount>`
    + (e.prepaid > 0 ? `<ram:TotalPrepaidAmount>${amount(e.prepaid)}</ram:TotalPrepaidAmount>` : '')
    + `<ram:DuePayableAmount>${amount(e.payable)}</ram:DuePayableAmount>`
    + '</ram:SpecifiedTradeSettlementHeaderMonetarySummation>'
    + (e.precedingInvoice ? `<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${escapeXml(e.precedingInvoice)}</ram:IssuerAssignedID></ram:InvoiceReferencedDocument>` : '')
    + '</ram:ApplicableHeaderTradeSettlement>'
    + '</rsm:SupplyChainTradeTransaction>'
    + '</rsm:CrossIndustryInvoice>\n'
}
