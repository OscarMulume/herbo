// ==============================================================================
// app/layout.tsx — Layout racine de l'application
// ==============================================================================

import type { Metadata } from 'next';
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
  themeColor: '#1f7a4d',
  viewport: 'width=device-width, initial-scale=1',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Herbo' },
};

/**
 * Layout racine : fournisseurs globaux (panier) + langue + diffusion du style.
 * @param children - Contenu de la route active.
 * @returns La structure HTML globale.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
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