# Rapport : suivi des colis, sécurité et messages clients (14 décembre 2026)

Branche : `amelioration/suivi-securite-messages-2026-12-14`. Rien n'est publié : la boutique en ligne ne change qu'après fusion dans `main`, avec l'accord d'Oscar.

## Ce qui a été fait

### Sécurité (migration `0007_securite_suivi_messages.sql`)
- Un client ne peut plus créer une commande directement dans la base : seules les fonctions serveur (paiement) le font, au bon prix.
- Un client ne peut plus changer le montant ni se marquer « payé » : un déclencheur bloque toute modification interdite. Il peut seulement corriger son adresse tant que la commande est « en attente ».
- Un livreur ne peut changer que le statut de ses propres livraisons (« en cours de livraison », « livrée »). Correction d'un bug : les mises à jour échouaient toutes faute de droit de lecture sur `driver_zones`.
- Historique des statuts (`order_status_events`).
- En-têtes de sécurité compatibles GitHub Pages (balise CSP sans casser l'assistant ni Supabase, politique de référent).

### Suivi des colis
- Page publique `/suivi` : numéro de commande + téléphone, frise des étapes, carte OpenStreetMap gratuite (Leaflet), actualisation toutes les 20 secondes pendant la livraison.
- La fonction `track_order` ne répond que si le téléphone correspond, et bloque après 20 essais en 10 minutes.
- Espace livreur `/livreur` : ses livraisons, appel du client, itinéraire, partage de position **seulement pendant la livraison et avec son accord**, position effacée à la livraison ou à l'annulation, cachée après 30 minutes sans nouvelle.
- Le téléphone devient obligatoire à la commande et est enregistré sur la commande.

### Messages clients
- Dans l'administration des commandes : message prêt (reçue, payée, en route, livrée, annulée) avec lien de suivi, ouvert dans WhatsApp ou en SMS **vers le numéro du client de cette commande uniquement**. Le journal dit « préparé », jamais « envoyé ».
- Envoi totalement automatique : nécessite un fournisseur payant (WhatsApp Business Platform ou SMS). Non activé.

### Codes QR (ajout du 14 décembre, demande « option code QR partout »)
- Générés dans le navigateur (bibliothèque `qrcode`), sans service externe, téléchargeables en PNG.
- Confirmation de commande et page de suivi : code QR qui ouvre le suivi de la commande (le téléphone reste demandé).
- Chaque produit : bouton « Partager (code QR) » ; le lien ouvre le catalogue positionné sur le produit.
- Administration : code QR de la boutique (affiches, autocollants) et code QR de chaque colis pour l'étiquette.
- Espace livreur : lecture d'un code QR avec la caméra (navigateurs qui ont un lecteur intégré, comme Chrome sur Android), ou saisie du numéro, pour vérifier qu'un colis fait partie de ses livraisons. Rien n'est enregistré en base.
- Pied de page (toutes les pages) : bouton « Partager le site (code QR) ».
- Sur téléphone, bouton « Partager » qui ouvre WhatsApp ou les autres applications du téléphone.
- Vérification (18 décembre) : chaque code (site, produit, commande) est relu par un lecteur QR dans les tests, en petite et grande taille.
- Paiement par code QR mobile money : non inclus.

### Thèmes jour et nuit
- Les deux thèmes existaient déjà. Le bouton affiche maintenant « Jour » ou « Nuit », plus grand, accessible ; couleur de la barre du navigateur selon le thème.

### Autres
- Carte centrée sur Kinshasa par défaut.
- Correction d'une boucle de rechargement dans l'administration (client Supabase recréé à chaque rendu).

## Vérifications
- `npm run typecheck` : OK. `npm run lint` : aucune erreur.
- `npm test` : 50 tests verts (dont 13 tests SQL sur une base locale PGlite), 1 ignoré.
- `npm run build` : 11 pages générées sans erreur.

## En attente d'Oscar
1. Base de données : le projet Supabase de Herbo n'est pas parmi les projets connectés. Le reconnecter, ou installer Herbo dans le projet actif `pos-pro-msec` dans son propre espace.
2. Appliquer la migration 0007 en ligne (après son accord).
3. Publier (fusion dans `main`).
4. Thème « type Cyberleak » : lien ou capture à fournir.
