export interface CompanySettings {
    companyName: string
    phoneNumber: string
    address: string
    footerNote?: string
    primaryColor: string
    vatNumber: string
    logoUrl?: string
    logoData?: Uint8Array
    iban: string
    bic: string
    cgv?: string
    /** Taille du texte des CGV imprimées avec les factures, en points */
    cgvFontSize?: number
}

/** Bornes du réglage de taille des CGV (en points). 4,5 pt est la taille d'origine des factures. */
export const CGV_FONT_SIZE = { default: 4.5, min: 4, max: 12, step: 0.5 } as const

export interface AppSettings {
    enableVente: boolean
    enableTransport: boolean
    enableGarage: boolean
    /** Style des factures PDF (dossier styles/ des modèles Typst) */
    invoiceStyle?: InvoiceStyle
    numbering?: NumberingSettings
    eInvoice?: EInvoiceSettings
    backup?: BackupSettings
    transportSettings?: TransportSettings
    venteSettings?: VenteSettings
    garageSettings?: GarageSettings
}

// Type pour les fonctionnalités disponibles
export interface Feature {
    name: 'enableVente' | 'enableTransport' | 'enableGarage'
    label: string
    description: string
    icon: string
    color: 'primary' | 'success' | 'warning' | 'error' | 'info' | 'neutral'
}

export interface VATSettings {
    vatRate: number
    displayVAT: boolean
    /** Les prix saisis sont hors TVA (ht) ou TVA comprise (ttc). TTC par défaut. */
    priceMode?: PriceMode
}

export type PriceMode = 'ht' | 'ttc'

export type InvoiceStyle = 'classique' | 'moderne' | 'epure'

export const INVOICE_STYLES: { value: InvoiceStyle, label: string, description: string }[] = [
    { value: 'classique', label: 'Classique', description: 'La mise en page historique : encadrés gris, totaux à droite.' },
    { value: 'moderne', label: 'Moderne', description: 'Bandeau à votre couleur, sections aérées, total mis en avant.' },
    { value: 'epure', label: 'Épuré', description: 'Noir et blanc, beaucoup d\'espace, votre couleur en simple accent.' }
]

/**
 * Numérotation des factures.
 * - daily : date du jour + compteur du jour (06122026-001), le format historique
 * - yearly : préfixe + année + compteur remis à zéro chaque année (F2026-0001)
 * - continuous : préfixe + compteur continu (F000152)
 */
export interface NumberingSettings {
    format: 'daily' | 'yearly' | 'continuous'
    prefix: string
    digits: number
    /** Premier numéro de la série (pour reprendre la suite d'un autre logiciel) */
    startAt: number
}

export const DEFAULT_NUMBERING: NumberingSettings = { format: 'daily', prefix: '', digits: 4, startAt: 1 }

export type EInvoiceFormat = 'none' | 'peppol' | 'facturx'

export interface EInvoiceSettings {
    format: EInvoiceFormat
    /** Délai de paiement en jours (date d'échéance de la facture électronique) */
    paymentTermsDays: number
    /** Motif indiqué quand la TVA n'est pas appliquée (factures sans TVA) */
    vatExemptionReason: string
    /** Pays de l'entreprise (code ISO), sinon déduit du numéro de TVA */
    sellerCountry: string
}

export const DEFAULT_EINVOICE: EInvoiceSettings = {
    format: 'none',
    paymentTermsDays: 30,
    vatExemptionReason: 'Régime particulier de franchise des petites entreprises',
    sellerCountry: ''
}

export interface BackupSettings {
    /** Sauvegarde automatique au démarrage (une fois par jour) */
    auto: boolean
    /** Nombre de sauvegardes automatiques conservées */
    keep: number
}

export const DEFAULT_BACKUP: BackupSettings = { auto: true, keep: 15 }

export interface TransportSettings {
    pricePerKm: number
    defaultMention: string
    vat: VATSettings
}

export interface VenteSettings {
    defaultMention: string
    vat: VATSettings
}

export interface GarageSettings {
    defaultMention: string
    vat: VATSettings
}