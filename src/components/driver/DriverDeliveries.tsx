'use client';

// ==============================================================================
// components/driver/DriverDeliveries.tsx — Espace livreur
// ------------------------------------------------------------------------------
// Le livreur se connecte, voit les commandes que l'admin lui a assignées,
// démarre la livraison et choisit de partager sa position. La position part
// seulement quand le partage est actif, seulement pour cette commande, au plus
// toutes les 15 secondes ; elle est effacée dès que la commande est livrée.
// Limite connue : un navigateur de téléphone coupe le GPS quand la page passe en
// arrière-plan. Le livreur garde donc la page ouverte pendant la course.
// ==============================================================================

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { createBrowserClient } from '@/lib/supabase/client';
import { env } from '@/lib/config/env';
import { STATUS_LABELS } from '@/lib/tracking/status';
import type { OrderStatus } from '@/types';
import { QrScanner } from '@/components/qr/QrScanner';
import { orderNumberFromScan } from '@/lib/qr/links';
import { normalizeOrderNumber } from '@/lib/tracking/status';

const SEND_EVERY_MS = 15_000;

interface Delivery {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  address: string;
  notes: string | null;
  phone: string | null;
  lat: number;
  lng: number;
}

function LoginForm({ client }: { client: SupabaseClient }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await client.auth.signInWithPassword({ email, password });
    if (err) setError('Connexion refusée. Vérifiez l’e-mail et le mot de passe.');
    setBusy(false);
  };

  return (
    <form className="panel" onSubmit={submit}>
      <h2>Connexion livreur</h2>
      <label className="field">
        <span>E-mail</span>
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="field">
        <span>Mot de passe</span>
        <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <p className="field-error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Connexion…' : 'Se connecter'}
      </button>
    </form>
  );
}

function DriverDeliveriesInner() {
  const [client] = useState(() => createBrowserClient());
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [scanned, setScanned] = useState<{ id: string | null; text: string } | null>(null);
  const watchId = useRef<number | null>(null);
  const lastSentAt = useRef(0);

  useEffect(() => {
    client.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = client.auth.onAuthStateChange((_e, next) => setSession(next));
    return () => sub.subscription.unsubscribe();
  }, [client]);

  const load = useCallback(async () => {
    if (!session) return;
    const { data, error: err } = await client
      .from('orders')
      .select('id, order_number, status, delivery_address, delivery_notes, customer_phone, delivery_lat, delivery_lng')
      .eq('driver_id', session.user.id)
      .in('status', ['paid', 'processing', 'out_for_delivery'])
      .order('created_at', { ascending: true });
    if (err) {
      setError('Impossible de charger vos livraisons. Votre compte a-t-il le rôle livreur ?');
      return;
    }
    setDeliveries(
      (data ?? []).map((r) => ({
        id: r.id as string,
        orderNumber: r.order_number as string,
        status: r.status as OrderStatus,
        address: r.delivery_address as string,
        notes: (r.delivery_notes as string | null) ?? null,
        phone: (r.customer_phone as string | null) ?? null,
        lat: Number(r.delivery_lat),
        lng: Number(r.delivery_lng),
      })),
    );
  }, [client, session]);

  useEffect(() => {
    void load();
  }, [load]);

  const stopSharing = useCallback(
    async (orderId: string | null) => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
      setSharingId(null);
      setLastSent(null);
      if (orderId) await client.rpc('driver_stop_sharing', { p_order_id: orderId });
    },
    [client],
  );

  // Arrêt du partage si la page est quittée.
  useEffect(() => () => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
  }, []);

  const startSharing = (orderId: string) => {
    if (!('geolocation' in navigator)) {
      setError('Ce téléphone ne donne pas accès au GPS.');
      return;
    }
    if (sharingId) void stopSharing(sharingId);
    setError(null);
    setSharingId(orderId);
    lastSentAt.current = 0;
    watchId.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        if (now - lastSentAt.current < SEND_EVERY_MS) return;
        lastSentAt.current = now;
        const { error: err } = await client.rpc('driver_share_position', {
          p_order_id: orderId,
          p_lat: pos.coords.latitude,
          p_lng: pos.coords.longitude,
          p_accuracy_m: Math.round(pos.coords.accuracy),
        });
        if (err) {
          setError('Position refusée : la commande doit être « en livraison » et vous être assignée.');
          void stopSharing(null);
          return;
        }
        setLastSent(new Date().toLocaleTimeString('fr-FR', { timeStyle: 'short', timeZone: 'Africa/Kinshasa' }));
      },
      () => {
        setError('Le GPS est refusé ou indisponible. Autorisez la localisation pour ce site.');
        void stopSharing(null);
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
  };

  const setStatus = async (orderId: string, status: OrderStatus) => {
    setError(null);
    const { error: err } = await client.from('orders').update({ status }).eq('id', orderId);
    if (err) {
      setError('Changement refusé. Seul le livreur assigné peut le faire.');
      return;
    }
    if (status === 'delivered' && sharingId === orderId) await stopSharing(null);
    await load();
  };

  const onScan = useCallback(
    (text: string) => {
      const number = orderNumberFromScan(text);
      const match = number ? deliveries.find((d) => normalizeOrderNumber(d.orderNumber) === number) : undefined;
      if (match) {
        setScanned({ id: match.id, text: `Commande ${match.orderNumber} : c’est bien une de vos livraisons.` });
        document.getElementById(`livraison-${match.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        setScanned({ id: null, text: 'Ce code ne correspond à aucune de vos livraisons. Vérifiez le colis.' });
      }
    },
    [deliveries],
  );

  if (!ready) return <p className="hint">Chargement…</p>;
  if (!session) return <LoginForm client={client} />;

  return (
    <div className="driver">
      <p className="hint">
        Votre position est envoyée seulement quand vous activez le partage, seulement pour la commande choisie, et elle
        est effacée à la livraison. Gardez cette page ouverte pendant la course : le téléphone coupe le GPS des pages
        en arrière-plan.
      </p>
      {error && <p className="field-error" role="alert">{error}</p>}
      {deliveries.length === 0 && <p className="notice">Aucune livraison ne vous est assignée pour le moment.</p>}
      {deliveries.length > 0 && (
        <div className="panel">
          <p className="hint">
            Scannez le code QR de l’étiquette du colis, ou celui que le client montre sur son téléphone, pour vérifier
            qu’il s’agit de la bonne commande.
          </p>
          <QrScanner onResult={onScan} />
          {scanned && (
            <p className={scanned.id ? 'notice' : 'field-error'} role="status">
              {scanned.text}
            </p>
          )}
        </div>
      )}
      <ul className="driver-list">
        {deliveries.map((d) => (
          <li key={d.id} id={`livraison-${d.id}`} className={`panel${scanned?.id === d.id ? ' driver-verified' : ''}`}>
            {scanned?.id === d.id && <p className="tracking-status">Code QR vérifié</p>}
            <h2>
              {d.orderNumber} · <span className="tracking-status">{STATUS_LABELS[d.status]}</span>
            </h2>
            <p>{d.address}</p>
            {d.notes && <p className="hint">Note du client : {d.notes}</p>}
            <div className="driver-actions">
              {d.phone && (
                <a className="btn btn-ghost" href={`tel:${d.phone.replace(/[^\d+]/g, '')}`}>
                  Appeler le client
                </a>
              )}
              <a
                className="btn btn-ghost"
                href={`https://www.openstreetmap.org/directions?to=${d.lat}%2C${d.lng}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Itinéraire
              </a>
              {d.status !== 'out_for_delivery' ? (
                <button type="button" className="btn btn-primary" onClick={() => void setStatus(d.id, 'out_for_delivery')}>
                  Démarrer la livraison
                </button>
              ) : (
                <>
                  {sharingId === d.id ? (
                    <button type="button" className="btn btn-ghost" onClick={() => void stopSharing(d.id)}>
                      Arrêter le partage de ma position
                    </button>
                  ) : (
                    <button type="button" className="btn btn-primary" onClick={() => startSharing(d.id)}>
                      Partager ma position
                    </button>
                  )}
                  <button type="button" className="btn btn-primary" onClick={() => void setStatus(d.id, 'delivered')}>
                    Marquer livrée
                  </button>
                </>
              )}
            </div>
            {sharingId === d.id && (
              <p className="hint" role="status">
                Partage actif{lastSent ? ` · dernier envoi à ${lastSent}` : ' · en attente du GPS…'}
              </p>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-ghost" onClick={() => void client.auth.signOut()}>
        Se déconnecter
      </button>
    </div>
  );
}

/** Espace livreur : il faut la base en ligne, sinon on l'explique simplement. */
export function DriverDeliveries() {
  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    return (
      <p className="tracking-notice" role="status">
        L’espace livreur sera disponible dès que la boutique en ligne sera reliée à sa base de données.
      </p>
    );
  }
  return <DriverDeliveriesInner />;
}
