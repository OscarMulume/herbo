'use client';

// Bouton qui ouvre ou ferme un code QR de partage (produit, site…).

import { useState } from 'react';
import { QrCode } from './QrCode';

export interface ShareQrButtonProps {
  /** Calcule l'adresse au clic (le navigateur connaît alors l'adresse du site). */
  getValue: () => string;
  caption: string;
  fileName: string;
  label: string;
  size?: number;
}

export function ShareQrButton({ getValue, caption, fileName, label, size = 160 }: ShareQrButtonProps) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <div className="product-share">
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        aria-expanded={value !== null}
        onClick={() => setValue((v) => (v === null ? getValue() : null))}
      >
        {value === null ? label : 'Fermer'}
      </button>
      {value !== null && <QrCode value={value} caption={caption} fileName={fileName} size={size} />}
    </div>
  );
}
