import type { TemplateBase } from "./common";

export interface TemplateTransportDetails {
    from: string;
    to: string;
    distance: number;
}

export interface TemplateTransport extends TemplateBase {
    transport: TemplateTransportDetails;
    pricePerKm: number;
    pickupPrice: number;
}
