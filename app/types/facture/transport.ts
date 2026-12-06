import { FactureBase, type FactureBaseDB } from "~/types/facture/common";
import type { CompanySettings, InvoiceStyle } from "../settings";
import type { TemplateTransport } from "../typst/transport";
import { roundAmount, type TotalsLine } from "~/utils/invoice-totals";

export class FactureTransport extends FactureBase {
    override type: 'transport';
    transport_date: string;
    departure_location: string;
    arrival_location: string;
    distance: number;
    price_per_km: number;
    pickup_price: number;

    constructor(data: Partial<FactureTransport>) {
        super(data);
        this.type = 'transport';
        this.transport_date = data.transport_date || new Date().toISOString();
        this.departure_location = data.departure_location || '';
        this.arrival_location = data.arrival_location || '';
        this.distance = data.distance || 0;
        this.price_per_km = data.price_per_km || 0;
        this.pickup_price = data.pickup_price || 0;
    }

    override toDb(): FactureBaseDB & FactureTransportDB {
        return {
            ...super.toDb(),
            facture_id: this.id,
            transport_date: this.transport_date,
            departure_location: this.departure_location,
            arrival_location: this.arrival_location,
            distance: this.distance,
            price_per_km: this.price_per_km,
            pickup_price: this.pickup_price
        };
    }

    override totalsLines(defaultVatRate: number): TotalsLine[] {
        return [
            { amount: roundAmount((this.distance || 0) * (this.price_per_km || 0)), vatRate: defaultVatRate },
            { amount: this.pickup_price || 0, vatRate: defaultVatRate }
        ];
    }

    override toTypst(companySettings: CompanySettings, options: { style: InvoiceStyle }): Omit<TemplateTransport, 'totals'> {
        return {
            ...super.toTypst(companySettings, options),
            transport: {
                from: this.departure_location || '',
                to: this.arrival_location || '',
                distance: this.distance || 0
            },
            pricePerKm: this.price_per_km || 0,
            pickupPrice: this.pickup_price || 0
        };
    }
}

export interface FactureTransportDB {
    facture_id: string;
    transport_date: string;
    departure_location: string;
    arrival_location: string;
    distance: number;
    price_per_km: number;
    pickup_price: number;
} 