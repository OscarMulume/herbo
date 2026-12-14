'use client';

// ==============================================================================
// components/dashboard/CustomerMessagePanel.tsx — Message au client en un geste
// ------------------------------------------------------------------------------
// Propose le message qui correspond au statut de la commande. Un appui ouvre
// WhatsApp (ou l'appli SMS) avec le texte prêt, adressé au numéro du client de
// CETTE commande. L'admin vérifie et envoie. Le journal note « préparé » (et
// non « envoyé ») : on ne peut pas savoir si l'envoi a été fait dans WhatsApp.
// ==============================================================================

import { useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  MESSAGE_KIND_LABELS,
  buildCustomerMessage,
  smsToCustomer,
  suggestedKind,
  whatsappToCustomer,
  type CustomerMessageKind,
} from '@/lib/notifications/customer-messages';

export interface PreparedMessage {
  kind: CustomerMessageKind;
  channel: 'whatsapp' | 'sms';
  preparedAt: string;
}

const KINDS = Object.keys(MESSAGE_KIND_LABELS) as CustomerMessageKind[];

function siteBaseUrl(): string {
  // Le site est servi sous /herbo (GitHub Pages) : le lien de suivi suit l'adresse réelle.
  return typeof window === 'undefined' ? '' : `${window.location.origin}/herbo`;
}

export function CustomerMessagePanel({
  client,
  order,
  history,
  onLogged,
}: {
  client: SupabaseClient;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: number;
    customerName?: string;
    customerPhone?: string;
    deliveryMessage: string | null;
  };
  history: PreparedMessage[];
  onLogged: (entry: PreparedMessage) => void;
}) {
  const [kind, setKind] = useState<CustomerMessageKind>(suggestedKind(order.status) ?? 'received');
  const [logError, setLogError] = useState<string | null>(null);

  const text = useMemo(
    () =>
      buildCustomerMessage(
        kind,
        {
          orderNumber: order.orderNumber,
          totalAmount: order.totalAmount,
          customerName: order.customerName,
          deliveryMessage: order.deliveryMessage,
        },
        siteBaseUrl(),
      ),
    [kind, order],
  );

  const wa = whatsappToCustomer(order.customerPhone, text);
  const sms = smsToCustomer(order.customerPhone, text);

  const log = async (channel: 'whatsapp' | 'sms') => {
    setLogError(null);
    const { error } = await client.from('customer_messages').insert({ order_id: order.id, kind, channel });
    if (error) {
      setLogError('Le message s’ouvre, mais le journal n’a pas pu être mis à jour.');
      return;
    }
    onLogged({ kind, channel, preparedAt: new Date().toISOString() });
  };

  return (
    <div className="mt-3 rounded-card border border-gray-200 p-3 dark:border-gray-700">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`msg-kind-${order.id}`} className="text-xs font-medium text-gray-500 dark:text-gray-400">
          Message au client
        </label>
        <select
          id={`msg-kind-${order.id}`}
          value={kind}
          onChange={(e) => setKind(e.target.value as CustomerMessageKind)}
          className="rounded-card border border-gray-300 px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
        >
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {MESSAGE_KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </div>

      <p className="mt-2 whitespace-pre-line rounded-card bg-gray-50 p-2 text-xs text-gray-700 dark:bg-gray-900 dark:text-gray-300">
        {text}
      </p>

      {wa || sms ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void log('whatsapp')}
              className="rounded-card bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-dark"
            >
              Ouvrir dans WhatsApp
            </a>
          )}
          {sms && (
            <a
              href={sms}
              onClick={() => void log('sms')}
              className="rounded-card border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 dark:border-gray-600 dark:text-gray-200"
            >
              Ouvrir en SMS
            </a>
          )}
        </div>
      ) : (
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
          Pas de numéro utilisable sur cette commande : impossible de préparer le message.
        </p>
      )}

      {logError && <p className="mt-2 text-xs text-rose-600" role="alert">{logError}</p>}

      {history.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-gray-400">
          {history.map((h, i) => (
            <li key={`${h.preparedAt}-${i}`}>
              {MESSAGE_KIND_LABELS[h.kind]} préparé ({h.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}) le{' '}
              {new Date(h.preparedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Kinshasa' })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
