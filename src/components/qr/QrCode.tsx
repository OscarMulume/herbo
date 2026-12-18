'use client';

// ==============================================================================
// components/qr/QrCode.tsx — Code QR généré dans le navigateur
// ------------------------------------------------------------------------------
// Généré localement (bibliothèque « qrcode »), sans service externe : fonctionne
// hors ligne et ne transmet l'adresse à personne. Téléchargeable en PNG pour
// l'imprimer (étiquette de colis, affiche, autocollant).
// ==============================================================================

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export interface QrCodeProps {
  /** Adresse encodée dans le code. */
  value: string;
  /** Texte sous le code (ex. le numéro de commande). */
  caption?: string;
  /** Nom du fichier PNG téléchargé, sans extension. */
  fileName?: string;
  /** Taille affichée en pixels. */
  size?: number;
}

export function QrCode({ value, caption, fileName = 'code-qr', size = 180 }: QrCodeProps) {
  const [svg, setSvg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  async function share() {
    try {
      await navigator.share({ title: caption ?? 'Herbo', url: value });
    } catch {
      // partage annulé par la personne : rien à faire
    }
  }

  useEffect(() => {
    let alive = true;
    // Noir sur blanc dans les deux thèmes : les lecteurs lisent mal un code clair sur fond sombre.
    QRCode.toString(value, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
      .then((out) => alive && setSvg(out))
      .catch(() => alive && setSvg(null));
    return () => {
      alive = false;
    };
  }, [value]);

  async function download() {
    const url = await QRCode.toDataURL(value, { width: 1024, margin: 2, errorCorrectionLevel: 'M' });
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName}.png`;
    a.click();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <figure className="qr">
      {svg ? (
        // SVG produit par la bibliothèque à partir de l'adresse : aucun contenu externe.
        <div
          className="qr-img"
          style={{ width: size, height: size }}
          role="img"
          aria-label={caption ? `Code QR : ${caption}` : 'Code QR'}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="qr-img qr-img-empty" style={{ width: size, height: size }} aria-hidden="true" />
      )}
      {caption && <figcaption>{caption}</figcaption>}
      <div className="qr-actions">
        {canShare && (
          <button type="button" className="btn btn-ghost" onClick={() => void share()}>
            Partager
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={() => void download()}>
          Télécharger
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => void copy()}>
          {copied ? 'Lien copié' : 'Copier le lien'}
        </button>
      </div>
    </figure>
  );
}
