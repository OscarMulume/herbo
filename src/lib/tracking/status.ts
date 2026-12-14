// ==============================================================================
// lib/tracking/status.ts — Statuts de commande lisibles et étapes du suivi
// ------------------------------------------------------------------------------
// Fonctions pures (testées) partagées par la page de suivi, l'espace livreur
// et le back-office.
// ==============================================================================

import type { OrderStatus } from '@/types';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Commande reçue',
  paid: 'Paiement confirmé',
  processing: 'En préparation',
  out_for_delivery: 'En route vers vous',
  delivered: 'Livrée',
  cancelled: 'Annulée',
};

/** Étapes affichées au client, dans l'ordre (l'annulation est à part). */
export const TRACKING_STEPS: OrderStatus[] = ['pending', 'paid', 'processing', 'out_for_delivery', 'delivered'];

export type StepState = 'done' | 'current' | 'todo';

/** État de chaque étape pour un statut donné (annulée : rien n'est « en cours »). */
export function stepStates(status: OrderStatus): Record<OrderStatus, StepState> {
  const index = TRACKING_STEPS.indexOf(status);
  const states = {} as Record<OrderStatus, StepState>;
  TRACKING_STEPS.forEach((step, i) => {
    if (status === 'cancelled') states[step] = 'todo';
    else if (i < index || status === 'delivered') states[step] = 'done';
    else if (i === index) states[step] = 'current';
    else states[step] = 'todo';
  });
  states.cancelled = status === 'cancelled' ? 'current' : 'todo';
  return states;
}

/** Âge d'une position en minutes (arrondi), ou null si la date est invalide. */
export function minutesSince(iso: string, now: Date = new Date()): number | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.round((now.getTime() - t) / 60_000));
}

/** Texte « il y a … » pour la dernière position du livreur. */
export function freshnessLabel(iso: string, now: Date = new Date()): string {
  const m = minutesSince(iso, now);
  if (m === null) return 'heure inconnue';
  if (m < 1) return "à l'instant";
  if (m === 1) return 'il y a 1 minute';
  return `il y a ${m} minutes`;
}

/** Distance à vol d'oiseau en km (formule de haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Normalise un numéro de commande saisi (espaces retirés, majuscules). */
export function normalizeOrderNumber(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}
