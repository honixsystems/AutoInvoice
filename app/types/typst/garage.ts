import type { TemplateBase } from "./common";

export interface TemplateGarageItem {
    description: string;
    quantity: number;
    /** "h" pour la main d'œuvre au temps passé */
    unit: string;
    unitPrice: number;
    vatRate: number;
    amount: number;
}

export interface TemplateGarage extends TemplateBase {
    vehicle: {
        brandModel: string;
        plate: string;
        vin: string;
        mileage: number | null;
    };
    items: TemplateGarageItem[];
}
