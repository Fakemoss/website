# fakemoss.com

Site de Fake Moss (Pierre Bayet) : [Astro](https://astro.build) pour les pages, [Sanity](https://www.sanity.io) pour modifier le contenu, Cloudflare pour l'hébergement.

Le contenu vient de Sanity (`active: true` dans `cms.json`). `src/content/site.json` est la copie de départ : la modifier ne change plus le site. Avec `active: false`, le site revient à cette copie, avec des cadres gris à la place des photos.

## 1. Mettre le site en ligne (Cloudflare)

1. Dans Cloudflare, ouvrir **Workers & Pages**, créer une application et importer le dépôt `Fakemoss/website`.
2. Réglages :
   - nom : `fakemoss` (le même que dans `wrangler.jsonc`)
   - commande de build : `npm run build`
   - commande de déploiement : `npx wrangler deploy`
   - variable de build : `NODE_VERSION` = `22.24.0`
3. Le site est visible sur une adresse en `workers.dev`, que Google n'indexe pas (voir `public/_headers`).
4. Quand le contenu est prêt : dans les réglages du Worker, **Domains & Routes**, ajouter `fakemoss.com`.

Ensuite, chaque modification envoyée sur la branche principale met le site à jour.

## 2. Espace d'édition (Sanity)

L'espace d'édition est publié avec le site, à l'adresse `/studio`. Le projet Sanity est `13zorijd` (identifiant public, indiqué dans `cms.json`).

1. Dans <https://www.sanity.io/manage/project/13zorijd>, onglet **API > CORS origins**, autoriser l'adresse du site (`https://fakemoss.com`, et l'adresse en `workers.dev`) en cochant **Allow credentials**.
2. Ouvrir `/studio`, se connecter, puis cliquer sur **Import > Charger les textes**. Rien n'est jamais écrasé.
3. Ajouter les photos. La musique vient des playlists SoundCloud : leur adresse est dans la fiche de chaque œuvre, où l'on peut aussi déposer un fichier MP3.
4. Dans `cms.json`, passer `active` à `true` : le site utilise alors Sanity.
5. Inviter Pierre dans l'onglet **Members** du projet.

## 3. Mettre le site à jour quand Pierre publie

1. Cloudflare : dans le Worker, **Settings > Builds > Deploy Hooks**, créer un hook sur la branche principale et copier son adresse. La garder secrète.
2. Sanity : dans <https://www.sanity.io/manage>, **API > Webhooks**, créer un webhook avec cette adresse, méthode `POST`, sur création, modification et suppression, dataset `production`.

Si Sanity est vide ou injoignable, la construction échoue volontairement et la version en ligne reste en place.

## 4. Référencement

- Ajouter `fakemoss.com` dans [Google Search Console](https://search.google.com/search-console) et y envoyer `https://fakemoss.com/sitemap-index.xml`.
- Mettre le lien du site sur Instagram, SoundCloud, Bandcamp, Spotify, Kiosk Radio…
- Si `pierrebayet.com` est acheté : l'ajouter à Cloudflare avec une règle de redirection 301 vers `https://fakemoss.com`.

## Travailler sur le site

```sh
npm install
npm run dev      # http://localhost:4321
npm run check    # vérifie le code
npm run build    # construit le site dans dist/
```

| Dossier | Contenu |
|---|---|
| `src/pages` | Les pages |
| `src/components/Player.astro` | Le lecteur (MP3 et SoundCloud) |
| `src/styles/global.css` | Tout le style |
| `src/lib/content.ts` | Lecture du contenu (Sanity ou local) |
| `studio` | L'espace d'édition Sanity |

La police Libre Franklin est hébergée avec le site. Aucun outil de suivi, et aucun cookie tant que le visiteur n'a pas cliqué sur « Listen on SoundCloud ».
