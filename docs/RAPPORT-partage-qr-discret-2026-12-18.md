# Rapport : version légère, codes QR de partage et site discret (18 décembre 2026)

Branche : `partage-qr-discret-2026-12-18`, partie de `main`. Elle ne touche pas à la base de données : elle peut être publiée avant le déplacement de l'ancienne base Supabase. Publication seulement avec l'accord d'Oscar.

## Contenu
- Bouton « Partager le site (code QR) » dans le pied de page de toutes les pages.
- Bouton « Partager (code QR) » sur chaque produit ; le lien ouvre le catalogue positionné sur le produit.
- Code QR de la boutique dans l'espace vendeur (affiches, autocollants).
- Boutons Télécharger (PNG), Copier le lien et Partager (sur téléphone).
- Site discret : balise `robots` « noindex, nofollow » sur toutes les pages, pour que les moteurs de recherche ne l'indexent pas.

## Limites
- Les codes QR de commande et de suivi restent dans la branche `amelioration/suivi-securite-messages-2026-12-14` : ils ont besoin de la base.
- La balise demande aux moteurs de ne pas indexer ; elle n'empêche pas quelqu'un qui a le lien d'ouvrir le site. Un accès sur invitation demande un autre hébergement (voir le point fait avec Oscar).

## Vérifications
- typecheck, lint : OK. Tests : 23 verts, 1 ignoré (dont la relecture des codes QR). Build : 9 pages.
