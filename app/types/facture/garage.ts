import { FactureBase, type FactureBaseDB } from "~/types/facture/common";
import type { CompanySettings, InvoiceStyle } from "~/types/settings";
import type { TemplateGarage } from "~/types/typst/garage";
import { roundAmount, type TotalsLine } from "~/utils/invoice-totals";

/** Ligne d'une facture garage (prestation du catalogue ou ligne libre). */
export interface GarageItem {
    /** Service du catalogue d'origine, s'il y en a un */
    service_id?: string;
    description: string;
    quantity: number;
    /** "h" pour la main d'œuvre au temps passé, vide sinon */
    unit: '' | 'h';
    unit_price: number;
    vat_rate: number;
}

export const garageItemAmount = (item: GarageItem): number => roundAmount((item.quantity || 0) * (item.unit_price || 0));

export class FactureGarage extends FactureBase {
    override type: 'garage';
    vehicle_brand: string;
    vehicle_model: string;
    vehicle_plate: string;
    vehicle_chassis: string;
    vehicle_mileage?: number;
    items: GarageItem[];

    constructor(data: Partial<FactureGarage>) {
        super(data);
        this.type = 'garage';
        this.vehicle_brand = data.vehicle_brand || '';
        this.vehicle_model = data.vehicle_model || '';
        this.vehicle_plate = data.vehicle_plate || '';
        this.vehicle_chassis = data.vehicle_chassis || '';
        this.vehicle_mileage = data.vehicle_mileage;
        this.items = data.items || [];
    }

    override toDb(): FactureBaseDB & FactureGarageDB {
        return {
            ...super.toDb(),
            facture_id: this.id,
            vehicle_brand: this.vehicle_brand,
            vehicle_model: this.vehicle_model,
            vehicle_plate: this.vehicle_plate,
            vehicle_chassis: this.vehicle_chassis,
            vehicle_mileage: this.vehicle_mileage,
            items: JSON.stringify(this.items)
        };
    }

    override totalsLines(_defaultVatRate: number): TotalsLine[] {
        return this.items.map(item => ({ amount: garageItemAmount(item), vatRate: item.vat_rate }));
    }

    override toTypst(companySettings: CompanySettings, options: { style: InvoiceStyle }): Omit<TemplateGarage, 'totals'> {
        return {
            ...super.toTypst(companySettings, options),
            vehicle: {
                brandModel: [this.vehicle_brand, this.vehicle_model].filter(Boolean).join(' '),
                plate: this.vehicle_plate,
                vin: this.vehicle_chassis,
                mileage: this.vehicle_mileage ?? null
            },
            items: this.items.map(item => ({
                description: item.description,
                quantity: item.quantity,
                unit: item.unit,
                unitPrice: item.unit_price,
                vatRate: item.vat_rate,
                amount: garageItemAmount(item)
            }))
        };
    }
}

export interface FactureGarageDB {
    facture_id: string;
    vehicle_brand?: string;
    vehicle_model?: string;
    vehicle_plate?: string;
    vehicle_chassis?: string;
    vehicle_mileage?: number;
    /** JSON des lignes (GarageItem[]) */
    items: string;
}
