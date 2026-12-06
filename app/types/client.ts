export class Client {
    id: string;
    name: string;
    phone?: string;
    email?: string;
    address?: string;
    vat?: string;
    /** Langue des factures envoyées à ce client */
    language: InvoiceLanguage;
    /** Code pays ISO (BE, FR…), utilisé pour les factures électroniques */
    country?: string;
    date_creation: string;
    date_modification: string;

    constructor(data: Partial<Client>) {
        this.id = data.id || '';
        this.name = data.name || '';
        this.phone = data.phone;
        this.email = data.email;
        this.address = data.address;
        this.vat = data.vat;
        this.language = data.language || 'fr';
        this.country = data.country || undefined;
        this.date_creation = data.date_creation || new Date().toISOString();
        this.date_modification = data.date_modification || new Date().toISOString();
    }

    toDb(): ClientDB {
        return {
            id: this.id,
            name: this.name,
            phone: this.phone,
            email: this.email,
            address: this.address,
            vat: this.vat,
            language: this.language,
            country: this.country,
            date_creation: this.date_creation,
            date_modification: this.date_modification
        };
    }
}

export interface ClientDB {
    id: string;
    name: string;
    phone?: string;
    email?: string;
    address?: string;
    vat?: string;
    language?: InvoiceLanguage;
    country?: string;
    date_creation: string;
    date_modification: string;
}

export type InvoiceLanguage = 'fr' | 'en' | 'de'

export const INVOICE_LANGUAGES: { value: InvoiceLanguage, label: string }[] = [
    { value: 'fr', label: 'Français' },
    { value: 'en', label: 'English' },
    { value: 'de', label: 'Deutsch' }
]
