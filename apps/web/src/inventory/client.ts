import { authenticatedRead, authenticatedWrite } from '../auth';

export type Confidence = 'exact' | 'estimated' | 'unknown';
export interface Balance { ingredientId: string; variantId: string | null; location: string; unit: string; quantity: string; reserved: string; available: string; confidence: Confidence; uncertainty: string[] }
export interface StockEvent { id: string; kind: string; ingredientId: string; location: string; quantity: string; unit: string; reason: string; source: string; createdAt: string; confidence: Confidence; uncertainty: string; compensatesId?: string | null }
export interface BatchLocation { location: string; storageMethod: string; quantity: string; reserved: string; available: string }
export interface Batch { id: string; name: string; actualYield: string; unit: string; preparedAt: string; source: string; consumeBy: string | null; confidence: Confidence; uncertainty: string; locations: BatchLocation[]; status: string; safety: 'expired' | 'unverifiable' | 'within-window' }
export interface BatchEvent { id: string; kind: string; location: string; storageMethod: string; quantity: string; reservedDelta: string; reason: string; occurredAt: string }
export interface Reservation { id: string; ingredientId: string; location: string; quantity: string; unit: string; status: string }
const read = <T>(path: string) => authenticatedRead<T>(`inventory/${path}`);
const write = <T>(path: string, body: unknown) => authenticatedWrite<T>(`inventory/${path}`, 'POST', body);
export const inventory = {
  balances: () => read<Balance[]>('balances'), events: () => read<StockEvent[]>('events'),
  reservations: () => read<Reservation[]>('reservations'), batches: () => read<Batch[]>('batches'),
  batchHistory: (id: string) => read<BatchEvent[]>(`batches/${id}/operations`),
  event: (body: object) => write<StockEvent>('events', body), transfer: (body: object) => write<unknown>('transfers', body),
  reserve: (body: object) => write<unknown>('reservations', body), release: (id: string, body: object) => write<unknown>(`reservations/${id}/release`, body),
  batch: (body: object) => write<Batch>('batches', body), operation: (id: string, body: object) => write<Batch>(`batches/${id}/operations`, body),
};
