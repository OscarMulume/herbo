'use client';

// Bouton « Partager » d'une carte produit : affiche le code QR du produit.

import { useState } from 'react';
import { QrCode } from './QrCode';
import { productUrl, siteBaseUrl } from '@/lib/qr/links';

export function ProductShareQr({ slug, name }: { slug: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="product-share">
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? 'Fermer' : 'Partager (code QR)'}
      </button>
      {open && <QrCode value={productUrl(siteBaseUrl(), slug)} caption={name} fileName={`herbo-${slug}`} size={160} />}
    </div>
  );
}
