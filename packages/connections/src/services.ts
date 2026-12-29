import { FAKTUROID, fakturoid, type Invoicing } from './fakturoid';
import type { InvoicingService, Service } from './service';
import { TRADING_212, trading212, type Portfolio } from './trading212';

/** What the app gets from each service. This and `servicesAt` are the places to add one. */
export interface Shown {
  trading212: Portfolio;
  fakturoid: Invoicing;
}
export type ServiceId = keyof Shown;

/** What each one saves is only its own business. */
export type Services = { [Id in ServiceId]: Service<any, Shown[Id]> } & { fakturoid: InvoicingService<any, Invoicing> };

/** Tests use other addresses. */
export const servicesAt = (addresses: Partial<Record<ServiceId, string>> = {}): Services => ({
  trading212: trading212(addresses.trading212 ?? TRADING_212),
  fakturoid: fakturoid(addresses.fakturoid ?? FAKTUROID),
});

export const isServiceId = (id: string): id is ServiceId => id === 'trading212' || id === 'fakturoid';
