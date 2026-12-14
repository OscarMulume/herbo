'use client';

// ==============================================================================
// components/tracking/TrackOrder.tsx — Suivi de colis côté client
// ------------------------------------------------------------------------------
// Le client saisit son numéro de commande et le téléphone utilisé à la commande.
// Pendant la livraison, la carte montre la dernière position partagée par le
// livreur ; la page se rafraîchit toute seule toutes les 20 secondes.
// ==============================================================================

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import { env } from '@/lib/config/env';
import { toFriendlyMessage } from '@/lib/utils/errors';
import { STATUS_LABELS, TRACKING_STEPS, distanceKm, freshnessLabel, stepStates } from '@/lib/tracking/status';
import { trackOrder, type TrackingResult } from '@/services/tracking.service';
import { QrCode } from '@/components/qr/QrCode';
import { orderTrackingUrl, siteBaseUrl } from '@/lib/qr/links';

const TrackingMap = dynamic(() => import('./TrackingMap'), {
  ssr: false,
  loading: () => <p className="map-loading">Chargement de la carte…</p>,
});

const REFRESH_MS = 20_000;

export function TrackOrder() {
  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const query = useRef<{ number: string; phone: string } | null>(null);

  // Numéro prérempli depuis le lien reçu (…/suivi/?commande=CMD-…).
  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.search).get('commande');
    if (fromLink) setOrderNumber(fromLink);
  }, []);

  const lookup = useCallback(async (silent: boolean) => {
    if (!query.current) return;
    if (!silent) {
      setBusy(true);
      setError(null);
    }
    try {
      const data = await trackOrder(createBrowserClient(), query.current.number, query.current.phone);
      setResult(data);
      setError(null);
    } catch (err) {
      if (!silent) setResult(null);
      setError(toFriendlyMessage(err));
    } finally {
      if (!silent) setBusy(false);
    }
  }, []);

  // Rafraîchissement automatique tant que le colis est en route.
  useEffect(() => {
    if (result?.status !== 'out_for_delivery') return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void lookup(true);
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [result?.status, lookup]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!orderNumber.trim() || phone.replace(/\D/g, '').length < 9) {
      setError('Indiquez le numéro de commande et le téléphone utilisé pour commander.');
      return;
    }
    query.current = { number: orderNumber, phone };
    void lookup(false);
  };

  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    return (
      <p className="notice" role="status">
        Le suivi en ligne n&apos;est pas encore activé. Pour une commande passée par WhatsApp, demandez où en est votre
        colis directement dans la conversation WhatsApp avec Herbo.
      </p>
    );
  }

  const states = result ? stepStates(result.status) : null;
  const doneAt = (status: string) => result?.events.filter((e) => e.status === status).pop()?.at;

  return (
    <div className="tracking">
      <form className="panel tracking-form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Numéro de commande</span>
          <input
            type="text"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="CMD-20261214-ABC123"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </label>
        <label className="field">
          <span>Téléphone utilisé pour la commande</span>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+243 8XX XXX XXX"
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Recherche…' : 'Suivre mon colis'}
        </button>
        {error && <p className="field-error" role="alert">{error}</p>}
      </form>

      {result && states && (
        <section className="panel" aria-labelledby="tracking-title" aria-live="polite">
          <h2 id="tracking-title">
            Commande {result.orderNumber} · <span className="tracking-status">{STATUS_LABELS[result.status]}</span>
          </h2>

          {result.status === 'cancelled' ? (
            <p className="notice">Cette commande a été annulée.</p>
          ) : (
            <ol className="tracking-steps">
              {TRACKING_STEPS.map((step) => {
                const at = doneAt(step);
                return (
                  <li key={step} className={`tracking-step ${states[step]}`}>
                    <span className="tracking-dot" aria-hidden="true" />
                    <span className="tracking-label">{STATUS_LABELS[step]}</span>
                    {at && states[step] !== 'todo' && (
                      <time dateTime={at} className="tracking-time">
                        {new Date(at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Kinshasa' })}
                      </time>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          {result.deliveryMessage && <p className="notice">{result.deliveryMessage}</p>}

          {result.status === 'out_for_delivery' && (
            <p className="hint" role="status">
              {result.courier
                ? `Dernière position du livreur ${freshnessLabel(result.courier.updatedAt)}, à environ ${distanceKm(result.courier, result.destination).toFixed(1)} km de chez vous (à vol d’oiseau). Mise à jour automatique.`
                : 'Le livreur est en route. Sa position apparaîtra ici dès qu’il la partage.'}
            </p>
          )}

          {result.status !== 'cancelled' && (
            <TrackingMap
              destination={result.destination}
              courier={result.courier ? { lat: result.courier.lat, lng: result.courier.lng } : null}
            />
          )}

          <details className="qr-details">
            <summary>Code QR de cette commande</summary>
            <p className="hint">Il ouvre cette page. Le numéro de téléphone reste demandé pour voir le suivi.</p>
            <QrCode
              value={orderTrackingUrl(siteBaseUrl(), result.orderNumber)}
              caption={result.orderNumber}
              fileName={`commande-${result.orderNumber}`}
            />
          </details>
        </section>
      )}
    </div>
  );
}
