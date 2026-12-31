# Sauvegarder et restaurer

| Protection | Fréquence | Protège de |
|---|---|---|
| Historique des versions | à chaque enregistrement | une mauvaise modification |
| Corbeille | à chaque suppression | une suppression par erreur |
| Sauvegarde en ligne | chaque nuit s'il y a du nouveau, 14 gardées | une grosse erreur collective |
| **Copie externe** | chaque nuit, à activer | la perte du projet Supabase |

Les trois premières sont dans le projet Supabase : elles disparaîtraient avec lui.

## Activer la copie externe

Le robot `.github/workflows/carnet-sauvegarde.yml` copie recettes, photos, comptes et données personnelles, chiffre le tout, puis le garde 60 jours sur GitHub. Il ne fait rien tant qu'il n'est pas configuré.

Sur GitHub, dans ce dépôt : **Settings > Secrets and variables > Actions > New repository secret**.

| Secret | Valeur |
|---|---|
| `CARNET_SUPABASE_URL` | la même adresse que `VITE_SUPABASE_URL` |
| `CARNET_SUPABASE_SECRET_KEY` | Supabase, **Project Settings > API Keys**, clé `sb_secret_…` |
| `CARNET_MOT_DE_PASSE_SAUVEGARDE` | une phrase de 16 caractères ou plus, inventée pour cela |

**Gardez cette phrase ailleurs aussi.** Sans elle, la copie est illisible, pour vous comme pour les autres. Elle doit être solide : ce dépôt est public, donc le fichier chiffré peut être téléchargé par n'importe quel compte GitHub. Rendre le dépôt privé est encore mieux.

Lancez ensuite le robot une première fois : **Actions > Carnet de cuisine - sauvegarde > Run workflow**. Vérifiez que le fichier apparaît en bas de la page et s'ouvre avec [7-Zip](https://www.7-zip.org).

À savoir :

- Le robot ne tourne que si son fichier est sur la **branche principale** du dépôt.
- Sur un dépôt public, GitHub suspend les robots programmés après 60 jours sans activité dans le dépôt. Il vous prévient par e-mail ; un clic les réactive.
- Ses appels quotidiens peuvent aussi éviter la pause des 7 jours, mais Supabase ne le garantit pas.
- La copie contient les notes privées de chacun. Prévenez les autres membres.

Sans GitHub : téléchargez de temps en temps **Paramètres > Sauvegardes > Sauvegarde complète (JSON)** et **Photos (ZIP)**. Ce ZIP est rangé pour être lu, pas pour être réimporté.

## Restaurer

**Une recette abîmée** : sur sa fiche, menu ⋯ > **Historique**, puis **Restaurer cette version**.

**Une recette supprimée** : **Paramètres > Corbeille**.

**Tout le carnet** : **Paramètres > Sauvegardes**, choisissez une sauvegarde en ligne ou un fichier JSON. Par défaut, seul ce qui manque est ajouté. Une option remet aussi les recettes existantes dans leur ancien état. Rien n'est jamais supprimé, et une sauvegarde de sécurité est faite juste avant.

**Le projet Supabase est perdu** :

1. Téléchargez la dernière copie depuis l'onglet **Actions** et décompressez-la avec 7-Zip.
2. Refaites les étapes 1 à 7 de l'[installation](INSTALLATION.md) avec un projet neuf.
3. Invitez chacun avec la **même adresse e-mail** (elles sont dans `comptes.json`). Les mots de passe ne sont pas dans la copie.
4. Dans l'application, restaurez `carnet-de-cuisine.json`.
5. Remettez photos et données personnelles, avec Node 22, depuis le dossier `carnet-de-cuisine` :

```bash
SUPABASE_URL=https://….supabase.co SUPABASE_SECRET_KEY=sb_secret_… node scripts/restauration-externe.mjs chemin/du/dossier
```

Le script n'écrase rien et peut être relancé, par exemple quand un membre en retard a créé son compte. L'historique des anciennes versions et les recettes de la corbeille ne sont pas dans la copie.
