import { describe, expect, it } from 'vitest';
import { orderNumberFromScan, orderTrackingUrl, productUrl, shopUrl, siteBaseUrl } from '@/lib/qr/links';

describe('adresses des codes QR', () => {
  const base = siteBaseUrl('https://oscarmulume.github.io/');

  it('construit les adresses de la boutique', () => {
    expect(base).toBe('https://oscarmulume.github.io/herbo');
    expect(shopUrl(base)).toBe('https://oscarmulume.github.io/herbo/');
    expect(productUrl(base, 'tisane-moringa')).toBe('https://oscarmulume.github.io/herbo/#produit-tisane-moringa');
    expect(orderTrackingUrl(base, 'CMD-1')).toBe('https://oscarmulume.github.io/herbo/suivi/?commande=CMD-1');
  });

  it('lit un numéro de commande depuis un code scanné', () => {
    expect(orderNumberFromScan('https://oscarmulume.github.io/herbo/suivi/?commande=cmd-20261214-abc')).toBe('CMD-20261214-ABC');
    expect(orderNumberFromScan(' cmd-20261214-abc ')).toBe('CMD-20261214-ABC');
  });

  it('ignore un code sans numéro de commande', () => {
    expect(orderNumberFromScan('https://oscarmulume.github.io/herbo/')).toBeNull();
    expect(orderNumberFromScan('')).toBeNull();
    expect(orderNumberFromScan('bonjour tout le monde !')).toBeNull();
  });
});
