// ==============================================================================
// app/suivi/page.tsx — Suivre ma commande (page publique)
// ==============================================================================

import type { Metadata } from 'next';
import { TrackOrder } from '@/components/tracking/TrackOrder';

export const metadata: Metadata = {
  title: 'Suivre ma commande',
  description: 'Suivez votre colis Herbo avec votre numéro de commande et votre téléphone.',
  robots: { index: false },
};

export default function TrackingPage() {
  return (
    <main className="page">
      <section className="checkout">
        <h1>Suivre ma commande</h1>
        <p className="hint">
          Entrez le numéro reçu à la commande et le téléphone que vous avez donné. Pendant la livraison, vous voyez où
          se trouve votre colis sur la carte.
        </p>
        <TrackOrder />
      </section>
    </main>
  );
}
