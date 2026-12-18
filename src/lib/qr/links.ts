// ==============================================================================
// lib/qr/links.ts — Adresses encodées dans les codes QR de la boutique
// ------------------------------------------------------------------------------
// Un code QR ne contient qu'une adresse publique de la boutique : la page
// d'accueil, un produit ou la page de suivi d'une commande. Jamais de prix, de
// téléphone ni de donnée personnelle (le suivi demande toujours le téléphone).
// ==============================================================================

import { normalizeOrderNumber } from '@/lib/tracking/status';

/** Chemin de base du site (voir next.config.mjs). */
export const BASE_PATH = '/herbo';

/**
 * Adresse publique du site, avec le chemin de base, sans barre finale.
 * @param origin - Origine du site (par défaut celle du navigateur).
 */
export function siteBaseUrl(origin?: string): string {
  const o = origin ?? (typeof window === 'undefined' ? '' : window.location.origin);
  return `${o.replace(/\/+$/, '')}${BASE_PATH}`;
}

/** Adresse de la boutique (accueil). */
export function shopUrl(base: string): string {
  return `${base.replace(/\/+$/, '')}/`;
}

/** Ancre HTML d'un produit dans le catalogue. */
export function productAnchor(slug: string): string {
  return `produit-${slug}`;
}

/** Adresse d'un produit : le catalogue, positionné sur la carte du produit. */
export function productUrl(base: string, slug: string): string {
  return `${shopUrl(base)}#${productAnchor(slug)}`;
}

/** Adresse de la page de suivi d'une commande. */
export function orderTrackingUrl(base: string, orderNumber: string): string {
  return `${base.replace(/\/+$/, '')}/suivi/?commande=${encodeURIComponent(orderNumber)}`;
}

/**
 * Retrouve un numéro de commande dans le texte lu par la caméra : soit une
 * adresse de suivi (?commande=…), soit le numéro seul.
 * @returns Le numéro normalisé, ou null si rien d'exploitable.
 */
export function orderNumberFromScan(text: string): string | null {
  const raw = text.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const fromQuery = url.searchParams.get('commande');
    return fromQuery ? normalizeOrderNumber(fromQuery) || null : null;
  } catch {
    // Pas une adresse : on garde le texte s'il ressemble à un numéro.
  }
  if (!/^[\w-]{3,40}$/.test(raw.replace(/\s/g, ''))) return null;
  return normalizeOrderNumber(raw) || null;
}
