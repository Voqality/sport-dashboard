# Tests

## Résultats

Exécutés contre les vrais composants de Supabase (Postgres 17, Auth, PostgREST, Realtime, Storage, fonctions) lancés en local, avec les règles de sécurité du site en production.

| Test demandé | Vérifié par |
|---|---|
| 1 à 6 : gratin de courgettes, recherches, quantités pour 8, favoris, courses | `e2e/recettes.spec.ts` |
| 7 à 10 : Mode Cuisine, étapes, minuteurs simultanés, reprise | `e2e/cuisine.spec.ts` |
| 11 à 15 : deux téléphones, ajout, modification, synchronisation | `e2e/collaboration.spec.ts` |
| 16 : droits | `integration/backend.test.ts` (par la base), `e2e/collaboration.spec.ts` (écran) |
| 17 : modifications simultanées | `e2e/collaboration.spec.ts` |
| 18 : coupure et reconnexion | `e2e/collaboration.spec.ts` |
| 19 : sauvegardes et restauration | `e2e/outils.spec.ts`, `integration/sauvegarde-externe.test.ts` |
| 20 : iPhone et Android | **en partie**, voir ci-dessous |

## Ce qui n'a pas été vérifié

Les profils « iPhone » et « Android » des tests imitent la taille d'écran et le tactile, mais tournent tous deux dans Chromium. **Aucun vrai téléphone et aucun Safari n'ont été utilisés.** Rien n'a été déployé non plus sur vos comptes Supabase et Cloudflare. L'import par lien a été testé avec des pages simulées.

À faire une fois en ligne, sur un vrai iPhone et un vrai Android (15 minutes) :

- [ ] installer sur l'écran d'accueil, ouvrir par l'icône, se connecter
- [ ] ajouter une recette avec une photo prise sur le moment ; la voir arriver sur l'autre téléphone
- [ ] Mode Cuisine : l'écran reste allumé pendant deux minutes
- [ ] minuteur d'une minute : on entend la sonnerie (sur iPhone, vérifier le bouton silencieux)
- [ ] démarrer un minuteur, verrouiller une minute, déverrouiller : le temps restant est juste
- [ ] mode avion : ouvrir une recette, la modifier, couper le mode avion ; la modification part
- [ ] importer une recette depuis un site que vous utilisez
- [ ] exporter le PDF et l'ouvrir

## Relancer les tests

```bash
npm test                    # logique, sans réseau
npm run test:integration    # base de TEST uniquement : crée et supprime des comptes et des recettes
npm run build && npm run test:e2e
```

Les deux derniers demandent un Supabase local (`npx supabase start`, avec Docker), `install.sql` appliqué, et un fichier `.env.test.local` chargé dans le terminal :

```
TEST_SUPABASE_URL=http://127.0.0.1:54321
TEST_SUPABASE_KEY=        # clé publique affichée par « npx supabase status »
TEST_SUPABASE_SECRET=     # clé secrète affichée par la même commande
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=   # même clé publique
```

Les tests refusent une base distante. Avec WebKit installé (`npx playwright install webkit`), `E2E_WEBKIT=1 npm run test:e2e` utilise le moteur de Safari.
