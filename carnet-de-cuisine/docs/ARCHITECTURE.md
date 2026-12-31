# Architecture

## Vue d'ensemble

```
 iPhone · Android · tablette · PC
 ┌───────────────────────────────────────────┐
 │ Application React installable (PWA)       │
 │  copie locale des recettes (IndexedDB)    │  recherche et Mode Cuisine sans réseau
 │  file d'attente des modifications         │  rien n'est perdu hors connexion
 └──────────────┬────────────────────────────┘
                │ HTTPS et WebSocket, clé publique + session de la personne
 ┌──────────────▼────────────────────────────┐
 │ Supabase                                  │
 │  Auth       comptes, sur invitation       │
 │  Postgres   données, droits (RLS), règles │
 │  Realtime   diffusion des changements     │
 │  Storage    photos, accès privé           │
 │  Fonctions  invitations · lecture de page │
 └───────────────────────────────────────────┘
 Cloudflare ne sert que les fichiers de l'application : aucune donnée n'y passe.
```

## Choix qui protègent les données

1. **Une recette s'enregistre d'un bloc.** Ingrédients, étapes et photos passent par la fonction `save_recipe`, dans une seule transaction. Aucune écriture directe n'est autorisée sur ces tables.
2. **Chaque enregistrement annonce la version de départ.** Si quelqu'un a enregistré entre-temps, la base refuse et renvoie la version actuelle. L'application réunit ce qui est compatible et demande de choisir pour le reste.
3. **Chaque envoi porte un identifiant unique.** Renvoyé après une coupure, il n'est appliqué qu'une fois.
4. **Tout enregistrement garde une version complète**, avec l'auteur et la date. Revenir en arrière crée une nouvelle version.
5. **Supprimer met à la corbeille.** Seul un administrateur peut supprimer définitivement.
6. **Liste de courses : une ligne par ajout**, additionnée à l'affichage. Deux ajouts simultanés ne s'écrasent pas.
7. **Minuteurs : l'heure de fin est enregistrée**, pas un compte à rebours. Une page suspendue retrouve le bon temps.

## Base de données

Définie dans `supabase/migrations/` (7 fichiers commentés), assemblée dans `supabase/install.sql`.

| Domaine | Tables | Qui voit |
|---|---|---|
| Membres | `profiles`, `invitations`, `app_settings` | profils : membres ; invitations : admin |
| Recettes | `recipes`, `recipe_ingredients`, `recipe_steps`, `recipe_photos`, `recipe_categories`, `recipe_versions`, `categories` | tous les membres |
| Prix | `ingredient_prices` | tous les membres |
| Personnel | `favorites`, `recipe_user_data` (notes, quantités ajustées), `cook_logs`, `cooking_sessions`, `pantry_items` | la personne seule |
| Privé ou partagé | `collections`, `collection_recipes`, `shopping_lists`, `shopping_items` | propriétaire, et tous si partagé |
| Planning | `meal_plan` | tous les membres |
| Sauvegardes | `backups` | admin |

```
profiles ─┬─< recipes ─┬─< recipe_ingredients
          │            ├─< recipe_steps
          │            ├─< recipe_photos
          │            ├─< recipe_versions
          │            └─< recipe_categories >── categories (parent_id : rubrique > sous-catégorie)
          ├─< favorites, recipe_user_data, cook_logs, cooking_sessions >── recipes
          ├─< pantry_items
          ├─< collections ──< collection_recipes >── recipes
          └─< shopping_lists ──< shopping_items
meal_plan >── recipes
```

## Droits

Ils sont appliqués par la base (Row Level Security, fichier `…02_security.sql`), pas par l'interface. Masquer un bouton n'est qu'un confort.

| | Lecteur | Contributeur | Administrateur |
|---|---|---|---|
| Lire, chercher, Mode Cuisine, exporter PDF/CSV | oui | oui | oui |
| Favoris, notes, réalisations, stock (personnels) | oui | oui | oui |
| Ajouter, modifier, archiver une recette | non | oui | oui |
| Courses, planning, prix | consulter | oui | oui |
| Supprimer une recette, corbeille | non | non | oui |
| Catégories, membres, sauvegardes, restauration | non | non | oui |

- **Inscription** : un déclencheur sur `auth.users` refuse toute adresse non invitée, même si l'inscription publique est ouverte par erreur. Seul le tout premier compte est accepté sans invitation : il devient administrateur.
- **Clés** : l'application ne contient que la clé publique. La clé secrète reste chez Supabase, dans la fonction `admin-users`.
- **Mots de passe** : gérés et hachés par Supabase Auth ; l'application ne les stocke jamais.
- **Photos** : stockage privé, liens signés temporaires.
- **Notes privées** : aucun autre membre n'y accède par l'application. La personne qui administre le projet Supabase peut, elle, techniquement tout lire.

## Fichiers

```
carnet-de-cuisine/
├── src/
│   ├── lib/         logique pure et testée : recherche, unités, minuteurs, fusion, import, courses, coûts
│   ├── data/        accès aux données, session, temps réel, cache
│   ├── components/  éléments d'interface réutilisables, navigation
│   ├── features/    un dossier par domaine : recipes, cook, shopping, planning, pantry, collections, import, settings…
│   ├── App.tsx      routes
│   └── index.css    couleurs, polices, thème sombre
├── supabase/
│   ├── migrations/  schéma, droits et fonctions SQL
│   ├── install.sql  les mêmes réunis, à coller dans Supabase (généré)
│   └── functions/   admin-users (invitations), import-url (lecture d'une page)
├── scripts/         sauvegarde et restauration externes, icônes, génération SQL
├── tests/           unit · integration (vrai Supabase) · e2e (navigateur)
└── public/          icônes, en-têtes de sécurité
.github/workflows/carnet-sauvegarde.yml   copie externe chiffrée
```
