import { describe, expect, it } from 'vitest';
import {
  buildCustomerMessage,
  smsToCustomer,
  suggestedKind,
  toInternationalDigits,
  trackingUrl,
  whatsappToCustomer,
} from '@/lib/notifications/customer-messages';
import { distanceKm, freshnessLabel, normalizeOrderNumber, stepStates } from '@/lib/tracking/status';
import { mapTracking } from '@/services/tracking.service';

describe('numéros de téléphone RDC', () => {
  it.each([
    ['0812345678', '243812345678'],
    ['812345678', '243812345678'],
    ['+243 812 345 678', '243812345678'],
    ['00243812345678', '243812345678'],
  ])('%s -> %s', (input, expected) => {
    expect(toInternationalDigits(input)).toBe(expected);
  });

  it('refuse un numéro trop court ou vide', () => {
    expect(toInternationalDigits('12345')).toBeNull();
    expect(toInternationalDigits('')).toBeNull();
    expect(toInternationalDigits(null)).toBeNull();
  });
});

describe('messages clients', () => {
  const order = { orderNumber: 'CMD-20261214-ABC123', totalAmount: 25, customerName: 'Grâce', deliveryMessage: 'Entre 14 h et 17 h' };
  const base = 'https://oscarmulume.github.io/herbo/';

  it('propose le message qui suit le statut', () => {
    expect(suggestedKind('pending')).toBe('received');
    expect(suggestedKind('out_for_delivery')).toBe('out_for_delivery');
    expect(suggestedKind('processing')).toBeNull();
  });

  it('met le lien de suivi et le message du vendeur quand le colis part', () => {
    const text = buildCustomerMessage('out_for_delivery', order, base);
    expect(text).toContain('Bonjour Grâce,');
    expect(text).toContain('CMD-20261214-ABC123');
    expect(text).toContain('Entre 14 h et 17 h');
    expect(text).toContain('https://oscarmulume.github.io/herbo/suivi/?commande=CMD-20261214-ABC123');
  });

  it('construit le lien de suivi sans double barre', () => {
    expect(trackingUrl(base, 'CMD 1')).toBe('https://oscarmulume.github.io/herbo/suivi/?commande=CMD%201');
  });

  it('adresse WhatsApp et SMS au numéro du client seulement', () => {
    expect(whatsappToCustomer('0812345678', 'Salut')).toBe('https://wa.me/243812345678?text=Salut');
    expect(smsToCustomer('0812345678', 'Salut')).toBe('sms:+243812345678?body=Salut');
    expect(whatsappToCustomer(undefined, 'Salut')).toBeNull();
  });
});

describe('suivi', () => {
  it("place l'étape en cours", () => {
    const s = stepStates('processing');
    expect(s.pending).toBe('done');
    expect(s.processing).toBe('current');
    expect(s.delivered).toBe('todo');
    expect(stepStates('delivered').delivered).toBe('done');
    expect(stepStates('cancelled').cancelled).toBe('current');
  });

  it('dit depuis quand la position date', () => {
    const now = new Date('2026-12-14T12:10:00Z');
    expect(freshnessLabel('2026-12-14T12:09:50Z', now)).toBe("à l'instant");
    expect(freshnessLabel('2026-12-14T12:05:00Z', now)).toBe('il y a 5 minutes');
  });

  it('calcule une distance plausible dans Kinshasa', () => {
    // Gombe -> Limete : environ 6 à 8 km à vol d'oiseau.
    const d = distanceKm({ lat: -4.3036, lng: 15.3108 }, { lat: -4.3608, lng: 15.3444 });
    expect(d).toBeGreaterThan(5);
    expect(d).toBeLessThan(9);
  });

  it('normalise le numéro de commande', () => {
    expect(normalizeOrderNumber(' cmd-2026 1214-abc ')).toBe('CMD-20261214-ABC');
  });

  it('traduit les réponses du serveur', () => {
    expect(() => mapTracking({ found: false })).toThrow(/Aucune commande/);
    expect(() => mapTracking({ found: false, error: 'too_many_attempts' })).toThrow(/Trop d’essais/);
    const r = mapTracking({
      found: true,
      order_number: 'CMD-1',
      status: 'out_for_delivery',
      created_at: '2026-12-14T10:00:00Z',
      destination: { lat: -4.3, lng: 15.3 },
      courier: { lat: -4.31, lng: 15.31, updated_at: '2026-12-14T10:30:00Z' },
      events: [],
    });
    expect(r.courier).toEqual({ lat: -4.31, lng: 15.31, updatedAt: '2026-12-14T10:30:00Z' });
  });
});
