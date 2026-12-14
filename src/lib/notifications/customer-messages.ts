// ==============================================================================
// lib/notifications/customer-messages.ts — Messages aux clients sur LEUR commande
// ------------------------------------------------------------------------------
// Voie gratuite : l'admin touche un bouton, WhatsApp (ou l'appli SMS) s'ouvre
// avec le message déjà écrit, adressé au numéro donné par le client pour cette
// commande. L'admin vérifie puis envoie lui-même. Rien ne part tout seul et
// rien n'est envoyé à un numéro qui n'est pas celui de la commande.
//
// Voie payante (plus tard, si Oscar le décide) : WhatsApp Business Platform ou
// un fournisseur SMS, appelés depuis une Edge Function au changement de statut.
// ==============================================================================

import { formatMoney } from '@/lib/utils/formatters';

export type CustomerMessageKind = 'received' | 'paid' | 'out_for_delivery' | 'delivered' | 'cancelled';

export const MESSAGE_KIND_LABELS: Record<CustomerMessageKind, string> = {
  received: 'Commande reçue',
  paid: 'Paiement confirmé',
  out_for_delivery: 'En route',
  delivered: 'Livrée',
  cancelled: 'Annulée',
};

export interface CustomerMessageOrder {
  orderNumber: string;
  totalAmount: number;
  customerName?: string | null;
  deliveryMessage?: string | null;
}

/** Message suggéré selon le statut de la commande (null : rien à proposer). */
export function suggestedKind(status: string): CustomerMessageKind | null {
  switch (status) {
    case 'pending':
      return 'received';
    case 'paid':
      return 'paid';
    case 'out_for_delivery':
      return 'out_for_delivery';
    case 'delivered':
      return 'delivered';
    case 'cancelled':
      return 'cancelled';
    default:
      return null;
  }
}

/** Lien de suivi public de la commande (le client y ajoute son téléphone). */
export function trackingUrl(siteBaseUrl: string, orderNumber: string): string {
  const base = siteBaseUrl.replace(/\/+$/, '');
  return `${base}/suivi/?commande=${encodeURIComponent(orderNumber)}`;
}

/** Texte du message, en français, court et sans promesse non vérifiée. */
export function buildCustomerMessage(
  kind: CustomerMessageKind,
  order: CustomerMessageOrder,
  siteBaseUrl: string,
): string {
  const hello = order.customerName?.trim() ? `Bonjour ${order.customerName.trim()},` : 'Bonjour,';
  const ref = `commande ${order.orderNumber}`;
  const track = `Suivre votre colis : ${trackingUrl(siteBaseUrl, order.orderNumber)}`;
  const note = order.deliveryMessage?.trim() ? `\n${order.deliveryMessage.trim()}` : '';

  switch (kind) {
    case 'received':
      return `${hello}\nHerbo a bien reçu votre ${ref} (${formatMoney(order.totalAmount)}). Nous vous tenons au courant.\n${track}`;
    case 'paid':
      return `${hello}\nVotre paiement pour la ${ref} est confirmé. Nous préparons votre colis.\n${track}`;
    case 'out_for_delivery':
      return `${hello}\nVotre ${ref} est en route. Vous pouvez suivre le livreur sur la carte.${note}\n${track}`;
    case 'delivered':
      return `${hello}\nVotre ${ref} est indiquée comme livrée. Merci pour votre confiance. Un souci ? Répondez à ce message.`;
    case 'cancelled':
      return `${hello}\nVotre ${ref} a été annulée. Pour toute question, répondez à ce message.`;
    default:
      return `${hello}\nInformation sur votre ${ref}.\n${track}`;
  }
}

/**
 * Numéro au format international RDC, chiffres seulement (ex. 243812345678).
 * Accepte « 0812345678 », « 812345678 », « +243 812 345 678 », « 00243… ».
 * Renvoie null si le numéro ne ressemble pas à un numéro utilisable.
 */
export function toInternationalDigits(phone: string | null | undefined, defaultCountry = '243'): string | null {
  if (!phone) return null;
  let digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('0')) digits = defaultCountry + digits.slice(1);
  else if (digits.length === 9) digits = defaultCountry + digits;
  if (digits.length < 11 || digits.length > 15) return null;
  return digits;
}

/** Lien WhatsApp vers le client avec le message prérempli. */
export function whatsappToCustomer(phone: string | null | undefined, message: string): string | null {
  const digits = toInternationalDigits(phone);
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : null;
}

/** Lien SMS (appli SMS du téléphone de l'admin) avec le message prérempli. */
export function smsToCustomer(phone: string | null | undefined, message: string): string | null {
  const digits = toInternationalDigits(phone);
  return digits ? `sms:+${digits}?body=${encodeURIComponent(message)}` : null;
}
