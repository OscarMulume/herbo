// ==============================================================================
// app/livreur/page.tsx — Espace livreur (non indexé)
// ==============================================================================

import type { Metadata } from 'next';
import { DriverDeliveries } from '@/components/driver/DriverDeliveries';

export const metadata: Metadata = {
  title: 'Espace livreur',
  robots: { index: false, follow: false },
};

export default function DriverPage() {
  return (
    <main className="page">
      <section className="checkout">
        <h1>Mes livraisons</h1>
        <DriverDeliveries />
      </section>
    </main>
  );
}
