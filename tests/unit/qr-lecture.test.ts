import { describe, expect, it } from 'vitest';
import QRCode from 'qrcode';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { orderTrackingUrl, productUrl, shopUrl, siteBaseUrl } from '@/lib/qr/links';

// Vérifie qu'un téléphone peut relire chaque code QR : on génère l'image comme
// le site (petite taille affichée et grande taille téléchargée), puis on la lit.
const base = siteBaseUrl('https://oscarmulume.github.io');
const cases: Array<[string, string]> = [
  ['site', shopUrl(base)],
  ['produit', productUrl(base, 'herbe-citronnelle')],
  ['commande', orderTrackingUrl(base, 'CMD-20261214-ABC123')],
];

describe('lecture des codes QR', () => {
  it.each(cases)('le code QR %s se relit exactement', async (_name, url) => {
    for (const width of [160, 1024]) {
      const buf = await QRCode.toBuffer(url, { width, margin: 2, errorCorrectionLevel: 'M' });
      const png = PNG.sync.read(buf);
      const read = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
      expect(read?.data).toBe(url);
    }
  });
});
