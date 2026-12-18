'use client';

// Bouton « Partager le site » du pied de page : code QR de la boutique.

import { ShareQrButton } from './ShareQrButton';
import { shopUrl, siteBaseUrl } from '@/lib/qr/links';

export function SiteShareQr() {
  return (
    <ShareQrButton
      getValue={() => shopUrl(siteBaseUrl())}
      caption="Herbo"
      fileName="herbo-boutique"
      label="Partager le site (code QR)"
      size={180}
    />
  );
}
