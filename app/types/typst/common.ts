// Données envoyées aux modèles Typst (src-tauri/resources/typst/templates).
import type { InvoiceTotals } from '~/utils/invoice-totals'
import type { InvoiceStyle } from '~/types/settings'
import type { InvoiceLanguage } from '~/types/client'

export interface TemplateConfig {
    language: InvoiceLanguage;
    currency: string;
    primaryColor: string;
    date: string;
    invoiceId: string;
    cancellation: boolean;
    footerText: string;
    cgv: string;
    /** Taille du texte des CGV, en points */
    cgvFontSize: number;
    style: InvoiceStyle;
    /** Fichier joint au PDF (XML Factur-X) */
    attachment?: TemplateAttachment;
}

export interface TemplateAttachment {
    name: string;
    data: string;
    mime: string;
    description: string;
    relationship: 'alternative' | 'data' | 'source' | 'supplement';
}

export interface TemplateBiller {
    logo: Uint8Array;
    name: string;
    vat: string;
    bic: string;
    iban: string;
    address: string;
    phone: string;
}

export interface TemplateRecipient {
    name: string;
    phone: string;
    email: string;
    address: string;
    vat: string;
}

/** Données communes à tous les modèles */
export interface TemplateBase {
    config: TemplateConfig;
    biller: TemplateBiller;
    recipient: TemplateRecipient;
    notes: string;
    totals: InvoiceTotals;
}
