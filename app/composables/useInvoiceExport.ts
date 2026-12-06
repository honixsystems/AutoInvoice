// Génération des factures : aperçu, export PDF (+ facture électronique) et export comptable.
import { invoke } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import { openPath } from '@tauri-apps/plugin-opener'
import * as XLSX from 'xlsx'
import type { Facture, FactureType } from '~/types/facture/common'
import { DEFAULT_EINVOICE, type AppSettings, type CompanySettings } from '~/types/settings'
import { buildInvoiceDocument, einvoiceLines, invoiceFileName, invoiceVatSettings } from '~/utils/invoice-document'
import { peppolBlockers, prepareEInvoice, toFacturxCii, toPeppolUbl } from '~/utils/einvoice'

/** Requête d'export envoyée à Rust (src-tauri/src/export.rs) */
interface InvoiceExportRequest {
  fileName: string
  template: FactureType
  data: Record<string, unknown>
  options: { pdfA?: boolean, facturx?: { fileName: string, conformance: string } }
  xml?: string
}

const TYPE_LABELS: Record<FactureType, string> = { vente: 'Vente', transport: 'Transport', garage: 'Garage' }

export function useInvoiceExport() {
  const { companySettings, appSettings, loadSettings } = useSettings()
  const { loadFacturesForPeriod } = useFactures()

  const settings = async (): Promise<{ company: CompanySettings, app: AppSettings | null }> => {
    if (!companySettings.value) await loadSettings()
    if (!companySettings.value) throw new Error('Paramètres de l\'entreprise non trouvés')
    return { company: companySettings.value, app: appSettings.value }
  }

  /**
   * Prépare l'export d'une facture selon le format de facture électronique choisi.
   * `eInvoiceSkipped` explique pourquoi la facture électronique n'a pas pu être produite.
   */
  const prepareExport = (facture: Facture, company: CompanySettings, app: AppSettings | null) => {
    const doc = buildInvoiceDocument(facture, company, app)
    const fileName = invoiceFileName(facture)
    const request: InvoiceExportRequest = { fileName, template: doc.template, data: doc.data, options: {} }
    const eSettings = { ...DEFAULT_EINVOICE, ...app?.eInvoice }
    if (eSettings.format === 'none') return { request, eInvoiceSkipped: undefined as string | undefined }

    const client = facture.client
    const einvoice = prepareEInvoice({
      number: facture.id_comptable,
      issueDate: doc.data.config.date,
      creditNote: facture.cancelled === 1,
      seller: {
        name: company.companyName,
        vat: company.vatNumber,
        address: company.address,
        country: eSettings.sellerCountry || undefined,
        phone: company.phoneNumber
      },
      buyer: {
        name: client?.name || '',
        vat: client?.vat,
        address: client?.address,
        country: client?.country,
        email: client?.email,
        phone: client?.phone
      },
      lines: einvoiceLines(facture, Number(invoiceVatSettings(facture.type, app).vatRate) || 0),
      totals: doc.totals,
      iban: company.iban,
      bic: company.bic,
      paymentTermsDays: eSettings.paymentTermsDays,
      vatExemptionReason: eSettings.vatExemptionReason,
      note: facture.additional_notes,
      pdfFileName: `${fileName}.pdf`
    })

    if (eSettings.format === 'peppol') {
      const blockers = peppolBlockers(einvoice)
      if (blockers.length) return { request, eInvoiceSkipped: blockers.join(' ; ') }
      request.xml = toPeppolUbl(einvoice)
    } else {
      request.data = {
        ...doc.data,
        config: {
          ...doc.data.config,
          attachment: { name: 'factur-x.xml', data: toFacturxCii(einvoice), mime: 'text/xml', description: 'Factur-X', relationship: 'alternative' }
        }
      }
      request.options = { pdfA: true, facturx: { fileName: 'factur-x.xml', conformance: 'EN 16931' } }
    }
    return { request, eInvoiceSkipped: undefined }
  }

  /** PDF de la facture pour l'aperçu dans l'app. */
  const previewPdf = async (facture: Facture): Promise<Uint8Array> => {
    const { company, app } = await settings()
    const doc = buildInvoiceDocument(facture, company, app)
    return new Uint8Array(await invoke<number[]>('generate_pdf', { templateName: doc.template, data: doc.data }))
  }

  /** Enregistre la facture en PDF (et en XML Peppol si activé) puis l'ouvre. */
  const exportPdf = async (facture: Facture) => {
    const { company, app } = await settings()
    const { request, eInvoiceSkipped } = prepareExport(facture, company, app)
    const path = await save({
      title: 'Enregistrer la facture',
      defaultPath: `${request.fileName}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    if (!path) return null
    const xmlPath = await invoke<string | null>('export_invoice', { pdfPath: path, invoice: request })
    await openPath(path).catch(error => console.warn('Ouverture du PDF impossible :', error))
    return { path, xmlPath, eInvoiceSkipped }
  }

  /** Export comptable d'une période : archive ZIP avec les PDF (et XML) et un récapitulatif Excel. */
  const exportAccounting = async (start: string, end: string, types: FactureType[]) => {
    const { company, app } = await settings()
    const factures = await loadFacturesForPeriod(start, end, types)
    if (factures.length === 0) return { count: 0, path: null, skipped: [] as string[] }

    const prepared = factures.map(facture => ({ facture, ...prepareExport(facture, company, app) }))
    const rows = prepared.map(({ facture, request }) => {
      const totals = (request.data as { totals: ReturnType<typeof buildInvoiceDocument>['totals'] }).totals
      return [
        facture.id_comptable,
        new Date(facture.date_creation).toLocaleDateString('fr-FR'),
        TYPE_LABELS[facture.type],
        facture.cancelled === 1 ? 'Note de crédit' : 'Facture',
        facture.client?.name || '',
        facture.client?.vat || '',
        totals.totalExclVat,
        totals.totalVat,
        totals.totalInclVat,
        totals.deposit ?? 0,
        totals.due,
        `factures/${request.fileName}.pdf`
      ]
    })
    const sheet = XLSX.utils.aoa_to_sheet([
      ['N° de facture', 'Date', 'Type', 'Document', 'Client', 'TVA client', 'Total HT', 'TVA', 'Total TTC', 'Acompte', 'Reste à payer', 'Fichier'],
      ...rows
    ])
    sheet['!cols'] = [14, 11, 10, 14, 30, 16, 12, 10, 12, 10, 13, 40].map(wch => ({ wch }))
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, sheet, 'Factures')
    const spreadsheet = new Uint8Array(XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }))

    const path = await save({
      title: 'Enregistrer l\'export comptable',
      defaultPath: `export-comptable_${start}_${end}.zip`,
      filters: [{ name: 'Archive ZIP', extensions: ['zip'] }]
    })
    if (!path) return null
    const count = await invoke<number>('export_accounting', {
      zipPath: path,
      invoices: prepared.map(p => p.request),
      spreadsheet: Array.from(spreadsheet),
      spreadsheetName: 'recapitulatif.xlsx'
    })
    const skipped = prepared.filter(p => p.eInvoiceSkipped).map(p => `${p.facture.id_comptable} : ${p.eInvoiceSkipped}`)
    return { count, path, skipped }
  }

  return { previewPdf, exportPdf, exportAccounting }
}
