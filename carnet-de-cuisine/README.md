# Mon Carnet de Cuisine

Un carnet de recettes partagé par deux ou trois personnes, sur iPhone, Android, tablette et ordinateur. Une recette ajoutée par l'un apparaît chez les autres sans recharger la page.

- [Installer et mettre en ligne](docs/INSTALLATION.md) : commencez ici, comptez environ une heure
- [Architecture, base de données et droits](docs/ARCHITECTURE.md)
- [Sauvegarder et restaurer](docs/SAUVEGARDES.md)
- [Ce qui a été testé, et ce qui reste à vérifier](docs/TESTS.md)

## Limites à connaître

- **Minuteurs** : ils restent exacts si vous changez d'étape, quittez la recette ou rouvrez l'application. En revanche, un site web ne peut pas sonner si le téléphone est verrouillé ou l'application fermée. Le Mode Cuisine garde donc l'écran allumé ; pour une cuisson longue écran éteint, mettez aussi le minuteur du téléphone.
- **Import de photos** : fiable sur du texte imprimé net, peu fiable sur l'écriture manuscrite. Rien n'est enregistré sans votre vérification.
- **Import par lien** : certains sites bloquent la lecture automatique. Il reste alors le copier-coller.
- **Hors connexion** : on peut consulter, cuisiner, cocher et modifier. L'envoi se fait au retour du réseau, application ouverte.
- **Offre gratuite de Supabase** : le projet est mis en pause après 7 jours sans activité, et Supabase n'y fait aucune sauvegarde ([tarifs](https://supabase.com/pricing)). Voir la page Sauvegardes.

## Développement

```bash
npm install
cp .env.example .env.local   # puis renseigner les deux valeurs
npm run dev
```

`npm run build` vérifie les types et construit `dist/`. Après toute modification de `supabase/migrations/`, lancez `npm run sql` pour régénérer `supabase/install.sql`.
