// ==============================================================================
// app/layout.tsx — Layout racine de l'application
// ==============================================================================

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { SiteNav } from '@/components/nav/SiteNav';
import { SiteFooter } from '@/components/SiteFooter';
import { HerboAssistant } from '@/components/assistant/HerboAssistant';
import './globals.css';
import './theme.css';

/** Métadonnées SEO globales du site + PWA. */
export const metadata: Metadata = {
  title: {
    default: 'Remèdes & Produits de santé naturels',
    template: '%s · Remèdes et Produits naturels',
  },
  description:
    'E-commerce de remèdes traditionnels, huiles essentielles et produits de santé artisanaux, avec livraison à domicile.',
  manifest: '/herbo/manifest.webmanifest',
  // Site discret : demande aux moteurs de recherche de ne pas l'indexer ni suivre ses liens.
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
  referrer: 'strict-origin-when-cross-origin',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Herbo' },
};

/** Affichage mobile et couleur de la barre du navigateur (jour et nuit). */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#1f7a4d' },
    { media: '(prefers-color-scheme: dark)', color: '#111714' },
  ],
};

/**
 * Layout racine : fournisseurs globaux (panier) + langue + diffusion du style.
 * @param children - Contenu de la route active.
 * @returns La structure HTML globale.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        {/* Sécurité (GitHub Pages ne permet pas d'en-têtes HTTP) : pas de plugins,
            pas de changement de base d'URL, formulaires vers le site seulement,
            ressources forcées en HTTPS. Les scripts et connexions ne sont pas
            restreints ici pour ne pas casser l'assistant M-SEC et Supabase. */}
        <meta
          httpEquiv="Content-Security-Policy"
          content="object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests"
        />
      </head>
      <body>
        <Providers>
          <SiteNav />
          {children}
          <SiteFooter />
          <HerboAssistant />
        </Providers>
        <script
          dangerouslySetInnerHTML={{
            __html: `if('serviceWorker' in navigator){window.addEventListener('load',()=>{navigator.serviceWorker.register('/herbo/sw.js')})}`,
          }}
        />
      </body>
    </html>
  );
}