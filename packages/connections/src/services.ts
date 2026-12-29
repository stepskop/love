import type { Service } from './service';
import { TRADING_212, trading212, type Portfolio } from './trading212';

/** What the app gets from each service. This and `servicesAt` are the places to add one. */
export interface Shown {
  trading212: Portfolio;
}
export type ServiceId = keyof Shown;

/** What each one saves is only its own business. */
export type Services = { [Id in ServiceId]: Service<any, Shown[Id]> };

/** Tests use other addresses. */
export const servicesAt = (addresses: Partial<Record<ServiceId, string>> = {}): Services => ({
  trading212: trading212(addresses.trading212 ?? TRADING_212),
});

export const isServiceId = (id: string): id is ServiceId => id === 'trading212';
