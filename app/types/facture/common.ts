import type { Client } from "~/types/client";
import type { FactureVente } from "./vente";
import type { FactureTransport } from "./transport";
import type { FactureGarage } from "./garage";
import type { TemplateConfig, TemplateBiller, TemplateRecipient } from "~/types/typst/common";
import { CGV_FONT_SIZE, type CompanySettings, type InvoiceStyle } from "~/types/settings";
import type { TotalsLine } from "~/utils/invoice-totals";
import { formatDateForTypst } from "~/utils/date";

export type FactureType = 'vente' | 'transport' | 'garage';

export class FactureBase {
    id: string;
    type: FactureType;
    client?: Client;
    client_id?: string;
    date_creation: string;
    date_modification: string;
    additional_notes?: string;
    id_comptable: string;
    cancelled: number;

    constructor(data: Partial<FactureBase>) {
        this.id = data.id || '';
        this.type = data.type || 'vente';
        this.client = data.client;
        this.client_id = data.client_id;
        this.date_creation = data.date_creation || new Date().toISOString();
        this.date_modification = data.date_modification || new Date().toISOString();
        this.additional_notes = data.additional_notes;
        this.id_comptable = data.id_comptable || '';
        this.cancelled = data.cancelled || 0;
    }

    toDb(): FactureBaseDB {
        return {
            id: this.id,
            type: this.type,
            client_id: this.client_id,
            date_creation: this.date_creation,
            date_modification: this.date_modification,
            additional_notes: this.additional_notes,
            id_comptable: this.id_comptable,
            cancelled: this.cancelled
        };
    }

    /** Lignes de la facture pour le calcul des totaux (montants tels que saisis). */
    totalsLines(_defaultVatRate: number): TotalsLine[] {
        return [];
    }

    /** Acompte déjà versé, déduit du reste à payer. */
    depositAmount(): number | null {
        return null;
    }

    /** Montant saisi, avant calcul de la TVA (affiché dans les listes). */
    enteredAmount(): number {
        return this.totalsLines(0).reduce((sum, line) => sum + line.amount, 0);
    }

    /** Données communes envoyées aux modèles Typst (les totaux sont ajoutés par buildInvoiceDocument). */
    toTypst(companySettings: CompanySettings, options: { style: InvoiceStyle }): { config: TemplateConfig; biller: TemplateBiller; recipient: TemplateRecipient; notes: string } {
        return {
            config: {
                language: this.client?.language || 'fr',
                currency: '€',
                primaryColor: companySettings.primaryColor,
                date: formatDateForTypst(new Date(this.date_creation)),
                invoiceId: this.id_comptable,
                cancellation: this.cancelled === 1,
                footerText: companySettings.footerNote || '',
                cgv: companySettings.cgv || '',
                cgvFontSize: companySettings.cgvFontSize ?? CGV_FONT_SIZE.default,
                style: options.style
            },
            biller: {
                logo: companySettings.logoData || new Uint8Array(),
                name: companySettings.companyName,
                vat: companySettings.vatNumber,
                bic: companySettings.bic,
                iban: companySettings.iban,
                address: companySettings.address,
                phone: companySettings.phoneNumber
            },
            recipient: {
                name: this.client?.name || '',
                phone: this.client?.phone || '',
                email: this.client?.email || '',
                address: this.client?.address || '',
                vat: this.client?.vat || ''
            },
            notes: this.additional_notes || ''
        };
    }
}

export interface FactureBaseDB {
    id: string;
    type: FactureType;
    client_id?: string;
    date_creation: string;
    date_modification: string;
    additional_notes?: string;
    id_comptable: string;
    cancelled: number;
}

export type Facture = FactureVente | FactureTransport | FactureGarage;
