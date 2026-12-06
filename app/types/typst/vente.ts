import type { TemplateBase } from "./common";

export interface TemplateVehicle {
    brandModel: string;
    vin: string;
    mileage: number;
    color: string;
    type: string;
    firstRegistration: string;
    deliveredWith: string[];
}

export interface TemplateVente extends TemplateBase {
    vehicle: TemplateVehicle;
}
