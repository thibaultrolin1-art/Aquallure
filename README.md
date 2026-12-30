# Objectif nage — Maîtrisez votre allure.

Application web de calcul de temps de passage en natation. Ce dossier est prêt à être publié sur **GitHub Pages** (site statique, gratuit, sans serveur).

## Contenu du dossier

```
index.html              l'application complète (5 pages)
favicon.svg             icône d'onglet
manifest.webmanifest    installation sur téléphone (PWA)
.nojekyll               fichier vide demandé par GitHub Pages
assets/                 styles, scripts, images, polices
icons/                  icônes 192, 512 et apple-touch
```

## Publier sur GitHub Pages (environ 5 minutes)

1. Créez un compte sur [github.com](https://github.com) si vous n'en avez pas.
2. Cliquez sur **+** en haut à droite, puis **New repository**.
3. Nom du dépôt : `objectif-nage`. Choisissez **Public**. Ne cochez rien d'autre. Cliquez sur **Create repository**.
4. Sur la page du dépôt vide, cliquez sur le lien **uploading an existing file**.
5. Ouvrez ce dossier `Objectif-nage-github` sur votre ordinateur. Sélectionnez **tout son contenu** (les fichiers et les dossiers `assets` et `icons`, pas le dossier lui-même) et glissez-le dans la page GitHub.
   - Le fichier `.nojekyll` est caché sur Mac. Il n'est pas obligatoire : vous pouvez l'ignorer.
6. En bas de la page, cliquez sur **Commit changes**.
7. Dans le dépôt, cliquez sur **Settings** (onglet en haut), puis sur **Pages** dans le menu de gauche.
8. Sous **Build and deployment** :
   - **Source** : `Deploy from a branch`
   - **Branch** : `main` et dossier `/ (root)`
   - Cliquez sur **Save**.
9. Attendez 1 à 2 minutes, puis rechargez la page **Pages**. L'adresse du site s'affiche :
   `https://VOTRE-NOM.github.io/objectif-nage/`

C'est tout. Le site est en ligne et accessible à tous.

## Mettre à jour le site plus tard

Sur GitHub, ouvrez le fichier concerné (par exemple `index.html`), cliquez sur l'icône crayon, modifiez, puis **Commit changes**. Le site se met à jour en 1 à 2 minutes.

## Bon à savoir

- Aucun compte, aucune base de données, aucun paiement : tout fonctionne dans le navigateur du visiteur.
- Les calculs enregistrés restent dans le navigateur de chaque visiteur (stockage local). Ils ne sont pas partagés entre appareils.
- Toutes les adresses sont relatives : le site fonctionne aussi dans un sous-dossier, comme `VOTRE-NOM.github.io/objectif-nage/`.
- Pour tester en local avant de publier : ouvrez `index.html` dans un navigateur.
