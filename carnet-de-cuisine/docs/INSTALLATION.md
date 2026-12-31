# Installation

Il vous faut un compte [Supabase](https://supabase.com) (données) et un compte [Cloudflare](https://dash.cloudflare.com) (mise en ligne), tous deux gratuits. Les intitulés de menus peuvent changer légèrement ; le vocabulaire anglais ci-dessous est celui des tableaux de bord.

## 1. Créer le projet Supabase

**New project**, région européenne (Paris ou Francfort), et un mot de passe de base de données que vous rangez dans votre gestionnaire de mots de passe.

## 2. Créer la base

**SQL Editor > New query** : collez tout le contenu de [`supabase/install.sql`](../supabase/install.sql), puis **Run**. Une seule fois, sur un projet neuf.

Pour vérifier : **Table Editor** montre 62 lignes dans `categories`, et **Integrations > Cron** une tâche `carnet-sauvegarde-quotidienne`. Si cette tâche manque, activez `pg_cron` dans **Database > Extensions**, puis exécutez :

```sql
select cron.schedule('carnet-sauvegarde-quotidienne', '17 3 * * *', $$select private.store_backup('auto')$$);
```

## 3. Relever les deux valeurs publiques

Bouton **Connect** en haut du projet, ou **Project Settings > API Keys** :

| Variable | Où | Forme |
|---|---|---|
| `VITE_SUPABASE_URL` | Project URL | `https://….supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key | `sb_publishable_…` |

Ces deux valeurs sont faites pour être visibles dans le navigateur. La clé `sb_secret_…` ne doit **jamais** être mise ici, ni dans un fichier du dépôt.

## 4. Régler les comptes

Dans **Authentication** :

- **Sign In / Providers** : désactivez **Allow new users to sign up**. Laissez **Email** activé.
- **Email** : durée de validité des liens (**Email OTP expiration**) à `86400`, soit 24 h ; longueur minimale du mot de passe à `10`.

## 5. Déployer les deux fonctions

**Avec un terminal** (Node 22 installé), depuis le dossier `carnet-de-cuisine` :

```bash
npx supabase login
npx supabase link --project-ref VOTRE_REFERENCE   # la partie xxxx de https://xxxx.supabase.co
npx supabase functions deploy admin-users import-url
```

**Sans terminal** : **Edge Functions > Deploy a new function > Via Editor**. Créez `admin-users` et `import-url` (noms exacts) en y collant le fichier `index.ts` du dossier correspondant de `supabase/functions/`. Puis, dans les réglages de chacune, désactivez **Verify JWT**. C'est nécessaire avec les [nouvelles clés](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys) ; chaque fonction vérifie elle-même la session et le rôle.

Aucune clé à saisir : Supabase les fournit aux fonctions.

## 6. Créer votre compte administrateur

**Authentication > Users > Add user > Create new user** : votre e-mail, un mot de passe, **Auto Confirm User** coché. Ce premier compte devient administrateur. Faites-le avant de partager l'adresse du site. Votre prénom se règle ensuite dans l'application, sous **Paramètres**.

## 7. Mettre en ligne

Cloudflare : **Workers & Pages > Create > Import a repository**, puis choisissez ce dépôt.

| Réglage | Valeur |
|---|---|
| Nom du projet | `mon-carnet-de-cuisine` (identique à `wrangler.jsonc`) |
| Branche de production | celle qui contient ce dossier |
| Root directory | `carnet-de-cuisine` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Build variables | les deux variables de l'étape 3 |

Les variables sont lues **pendant la construction** : après un changement, relancez un déploiement. Vous obtenez une adresse en `….workers.dev`. Chaque envoi sur la branche met ensuite le site à jour.

Enfin, dans Supabase, **Authentication > URL Configuration** : mettez cette adresse dans **Site URL**, et la même suivie de `/**` dans **Redirect URLs**.

## 8. Inviter les autres

Dans l'application : **Gestion des utilisateurs > Inviter**. Indiquez prénom, e-mail et rôle ; vous obtenez un lien à envoyer vous-même, par message. La personne l'ouvre et choisit son mot de passe. Le lien sert une fois et dure 24 h ; vous pouvez en recréer un.

Aucun e-mail n'est envoyé : le service intégré de Supabase est limité à [2 messages par heure](https://supabase.com/docs/guides/auth/rate-limits), et aux seuls [membres de l'équipe du projet](https://supabase.com/docs/guides/auth/auth-smtp). Un mot de passe oublié se règle de la même façon, par un lien créé par l'administrateur. Si c'est vous, l'administrateur, qui perdez le vôtre : exécutez ceci dans **SQL Editor**.

```sql
update auth.users set encrypted_password = extensions.crypt('nouveau mot de passe', extensions.gen_salt('bf'))
where email = 'votre@adresse';
```

## 9. Installer sur les appareils

- **iPhone, iPad** : ouvrez l'adresse dans **Safari**, bouton Partager, **Sur l'écran d'accueil**. Ouvrez ensuite par l'icône et connectez-vous. L'application installée a son propre espace : connectez-vous dedans, pas seulement dans Safari.
- **Android** : dans **Chrome**, menu ⋮, **Ajouter à l'écran d'accueil** ou **Installer l'application**.
- **Windows** : dans Edge ou Chrome, icône d'installation dans la barre d'adresse.

Ouvrez l'application une fois avec du réseau : les recettes sont alors disponibles hors connexion.

## 10. Mettre en place la sauvegarde externe

Ne sautez pas cette étape : [SAUVEGARDES.md](SAUVEGARDES.md).

## Limites gratuites

| Service | Limite | Source |
|---|---|---|
| Supabase | base 500 Mo, photos 1 Go, 5 Go de trafic par mois, 2 projets actifs, pause après 7 jours d'inactivité, aucune sauvegarde | [tarifs](https://supabase.com/pricing) |
| Cloudflare | fichiers statiques gratuits et illimités | [tarifs Workers](https://developers.cloudflare.com/workers/platform/pricing/) |

Pour deux ou trois personnes, ce sont les photos qui comptent : elles sont réduites avant l'envoi. Un projet en pause se réactive depuis le tableau de bord Supabase.

## En cas de problème

| Symptôme | Cause probable |
|---|---|
| « Renseignez VITE_SUPABASE_URL… » | variables absentes lors de la construction (étape 7) |
| L'invitation ou l'import par lien échoue | fonctions non déployées, ou **Verify JWT** encore actif (étape 5) |
| « Connexion au serveur impossible » partout | projet Supabase en pause |
| Un membre désactivé voit encore ses recettes hors ligne | elles sont dans son téléphone ; l'accès est coupé dès qu'il se reconnecte |
