'use client';

// ==============================================================================
// components/theme/ThemeToggle.tsx — Interrupteur de thème ☀️ / 🌙
// ------------------------------------------------------------------------------
// Bascule entre le mode sombre et le mode clair. L'état initial provient de la
// préférence du navigateur (prefers-color-scheme) via next-themes.
// `mounted` évite toute erreur d'hydratation SSR (thème inconnu au premier rendu).
// ==============================================================================

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

/**
 * Bouton d'interrupteur Soleil/Lune.
 *
 * @returns Le bouton de bascule de thème (accessible au clavier).
 */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Thème nuit actif. Passer au thème jour' : 'Thème jour actif. Passer au thème nuit'}
      title={isDark ? 'Passer au thème jour' : 'Passer au thème nuit'}
      className="theme-toggle"
      aria-pressed={mounted ? isDark : undefined}
    >
      {/* Rendu uniquement après montage pour éviter l'écart SSR. */}
      {mounted ? (
        <>
          <span aria-hidden="true">{isDark ? '🌙' : '☀️'}</span>
          <span className="theme-toggle-text">{isDark ? 'Nuit' : 'Jour'}</span>
        </>
      ) : (
        <span className="theme-toggle-blank" aria-hidden="true" />
      )}
    </button>
  );
}
