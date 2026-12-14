// ==============================================================================
// services/tracking.service.ts — Suivi d'une commande (numéro + téléphone)
// ------------------------------------------------------------------------------
// Appelle le RPC public track_order : la base vérifie que le téléphone est bien
// celui de la commande, limite les essais, et ne renvoie la position du livreur
// que pendant la livraison.
// ==============================================================================

import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/lib/utils/errors';
import { normalizeOrderNumber } from '@/lib/tracking/status';
import type { OrderStatus } from '@/types';

export interface TrackingResult {
  orderNumber: string;
  status: OrderStatus;
  createdAt: string;
  deliveryMessage: string | null;
  destination: { lat: number; lng: number };
  courier: { lat: number; lng: number; updatedAt: string } | null;
  events: Array<{ status: OrderStatus; at: string }>;
}

interface RawTracking {
  found: boolean;
  error?: string;
  order_number?: string;
  status?: OrderStatus;
  created_at?: string;
  delivery_message?: string | null;
  destination?: { lat: number; lng: number };
  courier?: { lat: number; lng: number; updated_at: string } | null;
  events?: Array<{ status: OrderStatus; at: string }>;
}

/** Convertit la réponse brute du RPC (testé à part, sans réseau). */
export function mapTracking(raw: RawTracking | null): TrackingResult {
  if (!raw || !raw.found) {
    if (raw?.error === 'too_many_attempts') {
      throw new AppError('TOO_MANY_ATTEMPTS', 'Trop d’essais pour cette commande. Réessayez dans 10 minutes.');
    }
    throw new AppError(
      'TRACKING_NOT_FOUND',
      'Aucune commande ne correspond. Vérifiez le numéro de commande et le téléphone utilisé pour commander.',
    );
  }
  return {
    orderNumber: raw.order_number ?? '',
    status: raw.status ?? 'pending',
    createdAt: raw.created_at ?? '',
    deliveryMessage: raw.delivery_message ?? null,
    destination: raw.destination ?? { lat: 0, lng: 0 },
    courier: raw.courier ? { lat: raw.courier.lat, lng: raw.courier.lng, updatedAt: raw.courier.updated_at } : null,
    events: raw.events ?? [],
  };
}

export async function trackOrder(client: SupabaseClient, orderNumber: string, phone: string): Promise<TrackingResult> {
  const { data, error } = await client.rpc('track_order', {
    p_order_number: normalizeOrderNumber(orderNumber),
    p_phone: phone,
  });
  if (error) {
    throw new AppError('TRACKING_UNAVAILABLE', 'Le suivi est momentanément indisponible. Réessayez dans un instant.', {
      cause: error,
    });
  }
  return mapTracking(data as RawTracking);
}
