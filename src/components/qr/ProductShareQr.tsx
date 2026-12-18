'use client';

// Bouton « Partager » d'une carte produit : affiche le code QR du produit.

import { ShareQrButton } from './ShareQrButton';
import { productUrl, siteBaseUrl } from '@/lib/qr/links';

export function ProductShareQr({ slug, name }: { slug: string; name: string }) {
  return (
    <ShareQrButton
      getValue={() => productUrl(siteBaseUrl(), slug)}
      caption={name}
      fileName={`herbo-${slug}`}
      label="Partager (code QR)"
    />
  );
}
