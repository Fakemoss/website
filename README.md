# fakemoss.com

Site de Fake Moss (Pierre Bayet), fait avec [Astro](https://astro.build) et hébergé par Cloudflare. Tout passe par ce dépôt GitHub : chaque modification envoyée sur la branche `main` met le site à jour en 2 à 3 minutes.

## Modifier le site avec Claude

Connecter GitHub à Claude, puis demander par exemple :

> Dans le dépôt Fakemoss/website, lis le README, puis ajoute la date « 12.06.2027, … » dans « Next Dates ».

## Consignes pour Claude

- Tous les textes, dates et liens sont dans `src/content/site.json`. Ne changer que ce qui est demandé, garder les autres textes mot pour mot.
- Le site est en anglais. Toujours écrire « Pierre Bayet aka Fake Moss », jamais « Pierre Bayet » seul. Style : très sobre, noir sur `#d0dbc4`, police Libre Franklin. Les couleurs sont en haut de `src/styles/global.css`.
- Vérifier que le JSON est valide avant d'envoyer. Si la construction échoue, la version en ligne reste en place.
- Garder dans `site.json` une adresse `slug` déjà publiée, sinon les liens existants ne marchent plus.

| Élément de `site.json` | Contenu |
|---|---|
| `settings` | Nom, e-mails (`email`, `bookingEmail`), réseaux, titre et description pour Google |
| `works` | Les œuvres. `description` (facultatif) : texte pour Google seulement, non affiché. `group` : `previous` (liste principale) ou `collaboration` (menu Collaborations). Le plus petit `order` vient en premier. `upcoming` (facultatif) : prochaines dates, écrites « JJ.MM.AAAA, … », affichées sur la page de l'œuvre et retirées une fois passées |
| `releases` | Les sorties (menu Releases) : `label` et `url` |
| `upcoming` | Les dates à venir. `title` est le texte affiché ; `startDate` (AAAA-MM-JJ), `place` et `city` servent à Google |
| `past` | Les dates passées (menu « Past Dates »), la plus récente en premier : `dateLabel` et `title` |
| `biography` | La biographie |

Dans les textes longs, `\n\n` sépare deux paragraphes. Dans ces textes et dans les crédits (`facts`), `[mot](https://adresse)` fait un lien. Une date passée va de « Next Dates » à « Past Dates » à la mise à jour suivante du site.

### Ajouter une photo

1. Sur GitHub, ouvrir le dossier `src/photos`, puis **Add file > Upload files** et y glisser la photo (nom simple, sans espace ni accent, par exemple `relics.jpg`).
2. Dans l'œuvre (ou `biography`), ajouter :
   `"image": { "file": "relics.jpg", "credit": "Photo: Nom du photographe", "alt": "Description courte en anglais" }`

   Pour d'autres photos sur la même page, ajouter `"more": [{ "file": "…", "alt": "…" }]` dans `image` : chaque clic retourne la photo et montre la suivante (biographie, One Night Only, Relics).

Toutes les photos s'affichent au format 3:4. Si une photo d'un autre format est mal recadrée, ajouter `"focus": "0% 50%"` dans `image` (gauche-droite puis haut-bas, `50% 50%` sans rien préciser).

Toutes les photos ont un léger voile de la couleur du fond. Pour l'alléger sur une photo très sombre, ajouter `"veil": 0.15` dans `image` (0.25 sans rien préciser, 0 pour l'enlever).

Les différentes tailles et l’image de partage sont créées automatiquement. Rien ne s’affiche tant que le fichier n’est pas dans le dossier.

### L'écran d'entrée

L'en-tête, les onglets de l'accueil, les titres et les liens de Contact sont taillés dans le même marbre que les chaînes, et la mousse y pousse sous la souris, puis, si on reste, les lettres s'effritent en sable et se reforment quand on s'en va (`src/scripts/stone.ts`, et `src/scripts/sand.ts` pour le sable, commun aux chaînes). La pierre est dessinée à partir du vrai texte : rien à préparer pour un nouveau titre. Quand on écoute le MP3 d'une œuvre, la mousse pousse sous son titre de gauche à droite, au rythme de la musique. On peut cliquer dessus pour se déplacer dans le morceau ; la barre du bas fait pareil.

En arrivant sur l'accueil, un écran sombre montre « Fake Moss » taillé dans le même marbre que la chaîne (des images, `src/assets/enter`), une chaîne que la mousse gagne, puis tout s'effrite en sable (`ENTRY` dans `src/scripts/moss.ts`), pendant qu'une moisissure pâle pousse sur le noir (`src/scripts/enter-mould.ts`), et « Enter » (« Tap to enter » sur téléphone). On le voit une fois par visite : il ne revient pas en changeant de page ni en rechargeant, seulement quand on quitte le site et qu'on y revient. Un lien direct vers une autre page ne le montre pas. Tout est dans `src/components/Enter.astro`. En entrant, le marbre s’effondre (`src/scripts/fall.ts`) : le nom se brise, tombe sur la chaîne et l’emporte hors de l’écran. Simple fondu si l’appareil ne sait pas l’afficher, et rien si le visiteur a demandé moins d’animations.

### La pourriture

La page est une boîte de Petri (`src/scripts/mould.ts`) : la souris y sème des spores, ou le doigt sur téléphone, même pendant le défilement. Chacune arrive en poussière, devient un velours sombre éclairé d'un côté, s'effrite, et laisse une tache qui ne part plus. Les taches s'additionnent ; laissées seules cinq minutes, elles repartent plus grandes et plus pourries. Chaque visiteur a les siennes, gardées dans son navigateur, et tout redevient propre 24 heures après sa première spore. Durées et nombre maximum sont en haut du fichier, les couleurs (`DARK`, `OLIVE`, `AMBER`, `DUST`…) juste en dessous. La matière vient de trois images qui se répètent (`src/assets/mould`). Derrière les textes elle continue en plus pâle, pour qu'on puisse lire (`VEIL`), passe derrière les photos, et n'existe ni chez Mors, ni pour les visiteurs qui ont demandé moins d'animations.

### Les chaînes

Chaque titre de page (sauf l'accueil) est posé sur une chaîne de `src/assets/chains-moss`, tirée au sort à chaque chargement. Les pages Contact et Biography en ont une deuxième, différente : entre Bookings et les réseaux, et à la fin du texte. Sur l'accueil, deux chaînes différentes, tirées au sort de la même façon avec en plus celles de `chains-moss/home`, encadrent la liste des œuvres : la première œuvre de `site.json` s'affiche tout en haut, seule, avant Releases et Collaborations, et les suivantes entre les deux chaînes. Position, décalage et opacité : `.chain` dans `src/styles/global.css`.

Une petite chaîne, toujours la même, souligne « Fake Moss » sur toutes les pages (`src/components/BrandChain.astro`). Elle montre l'état de pourriture du site pour chaque visiteur (`src/scripts/level.ts`) : nue au départ, elle se couvre de mousse puis pourrit à mesure que les spores et les taches s'additionnent, garde son état d'une page à l'autre, et redevient propre avec le reste au bout de 24 heures. Chez Mors, elle garde sa mousse verte.

Sur Contact, « Bookings » ouvre d'abord un avertissement façon jeu vidéo (`src/components/Warning.astro`) ; ses textes sont dans `warning`, dans `src/content/site.json`.

La chaîne à la fin de Biography mène à une page cachée, `/rest/` (la souris y devient un temple en ruine, `src/assets/rest/temple.png`) : Mors, un minotaure en pixels, propose un repos en musique (le morceau entier, 25 min 50). La mousse sert de jauge : elle suit la chaîne jusqu'à lui, puis le recouvre jusqu'aux cornes à la fin du morceau. Un appui long accélère le tout : ×2 sur Mors (ou avec la flèche droite), ×3 sur la chaîne. Un double clic garde cette vitesse, un autre l'enlève ; les deux ensemble donnent ×6. Un clic sur la vitesse affichée en bas revient à la normale (« ×1 » s'affiche 2 secondes, puis « Pause »). À chaque accélération, Mors s'énerve : ses phrases sont dans `rest.angry`, vitesse par vitesse, dans un ordre tiré au sort, et chacune n'est dite qu'une fois par visite. Ces vitesses sont des fichiers à part (`_x2.mp3`, `_x3.mp3` et `_x6.mp3`, à refaire si le morceau change : `ffmpeg -i morceau.mp3 -af rubberband=tempo=2:channels=together -b:a 128k morceau_x2.mp3`), parce que changer la vitesse d'un son en cours le coupe sur téléphone. Si on refuse, il renvoie vers Biography. Ses phrases et le nom du fichier audio (dans `public/audio`) sont dans `rest`, dans `site.json` ; le dessin et la pousse dans `src/scripts/rest.ts`, les images dans `src/assets/rest`. Elle n'est ni dans le plan du site ni dans Google.

La chaîne, en marbre blanc, apparaît nue, puis se couvre lentement de mousse. Au bout d'une minute et demie, cette mousse pâlit et la chaîne s'effrite en sable clair, qui garde sa forme et tombe grain par grain (`ROT` dans `src/scripts/moss.ts`, `SAND` dans `src/scripts/sand.ts`). Sous la souris, ou sous un doigt qui reste appuyé, elle s'effrite en quelques secondes, puis revient à son état d'avant (`RUSH`). Seules la chaîne à la fin de Biography et la page de Mors gardent leur mousse verte : c'est un indice. Elle bouge très légèrement, maillon par maillon (`JOINTS` dans `src/scripts/moss.ts` : où ils s’articulent), comme dans un courant sous l’eau, et celles de l'écran d'entrée et de la fin de Biography tremblent comme un mirage, avec de temps en temps une image qui décroche (sauf si le visiteur a demandé moins d'animations). La durée de la mousse, l'ampleur et la vitesse du mouvement se règlent en haut de `src/scripts/moss.ts`. Chaque chaîne a donc trois images de même taille, exactement superposées : `-bare` (nue), `-moss` (couverte) et `-growth` (ordre de pousse, du noir au blanc). Pour retirer une chaîne, supprimer ses trois fichiers. Les images d'origine sont gardées dans `src/assets/chains` et `src/assets/chains-home` ; le site ne les utilise plus.

## La pièce de One Night Only

« Enter », sous la photo de One Night Only, ouvre `/work/one-night-only/enter/` : on marche dans les toilettes à la première personne pendant cinq minutes, puis on revient à la page précédente. L'écran titre montre la salle dans la pénombre, avec le titre, deux choix et l'avertissement (`room.yes`, `no`, `text`) ; « Enter » fait monter la lumière. Franchir la porte du club demande d'abord confirmation (`room.exit`) ; « Leave » et Échap font partir tout de suite.

- **Textes, durée et pistes :** `room` dans `site.json`. Les quatre MP3 vont dans `public/audio/`, dans l'ordre des enceintes 1 à 4. Une piste absente reste muette, une piste courte recommence.
- **Portes et chasse :** près d'une porte, « Open » ou « Close » apparaît (clic, touche E ou doigt) ; « Do Not Disturb » (`disturb`) seulement sur la porte aux chaussures (`feet`), les autres portes verrouillées ne disent rien (« Locked » : la porte du baiser, le temps qu'elle se charge). Le son de la chasse est `room.flush`. Les portes libres et la cabine à chasse se choisissent dans le plan (`free`, `open`, `flush`). Dans la dernière cabine du milieu (`guest`), derrière une porte fermée, Pierre est là, de dos (`room-guest.ts`) ; la porte refermée, il n'y a plus personne. Sous une porte verrouillée (`feet`), deux chaussures reculent quand on approche. Chaque appui sur « Do Not Disturb » toque. Au troisième, un papier glisse sous la porte et débloque la cabine `visit`, muette jusque-là (`hush`) : une cigarette y fume, un autre papier dit de fermer la porte. Des pas viennent, les chaussures s'arrêtent sous notre porte et on toque ; dehors, il n'y a personne (`room-visit.ts`, les temps y sont en haut du fichier ; le regard est guidé, la montre attend). Les textes des deux papiers sont dans `room.slips` (`\n` : à la ligne), écrits à la main sur le papier à lettres `src/assets/room/letter.png`, dessiné par `tools/letter/draw.py`. La cigarette se fume (« Smoke ») : on n'en voit que le bout, en bas de l'écran, et de temps en temps on tire dessus. Après quatre bouffées, en moins de trente secondes (`PUFFS`, `room-smoke.ts`), elle tombe d'elle-même et le mégot reste par terre. Le deuxième papier cache un étui en métal (`room-case.ts`), qu'on ouvre une fois le papier lu (il reste ouvert) ; il y a six cigarettes : la cigarette finie, on peut en reprendre une, elle s'allume au briquet. Le premier papier lu, la cabine aux chaussures s'ouvre aussi (`room-laser.ts`) : une clé y pend, gardée par trois faisceaux invisibles que seule la fumée de la cigarette montre (la phrase `smoking` le dit quelques secondes, à chaque cigarette, tant qu'on n'a pas la clé). Ils reviennent toutes les sept secondes (`TURN`) ; on passe quand celui de la porte est en haut. Touchés, l'alarme sonne, on est repoussé dehors et les portes claquent, mais on peut recommencer. La clé (on la prend en arrivant dessus, son dessin apparaît sous la montre) ouvre la porte au portrait, au bout des urinoirs (« Unlock »). Derrière (`room-butler.ts`, `COLD` dans le plan), une chambre froide et un vieux majordome qui suit le visiteur partout, son plateau à la main, comme dans un vieux jeu vidéo. « Take » prend une ligne et trouble la vue comme celle du téléphone. Il repasse par où l'on est passé, ne bloque jamais le chemin, et on peut l'enfermer en refermant la porte ; il regarnit alors son plateau. Il retourne attendre au froid pendant la scène des trois coups et la fin. Sa vitesse et sa distance sont en haut du fichier. Une fois par visite, un orage éclaire le rideau violet quand on le regarde, et l'ombre de Mors y apparaît brièvement (`BOLTS` dans `room-build.ts`). Le graffiti derrière le lavabo est dans l'image des textures (`tag`). L'affiche à lire (« Read ») est au bout de la rangée de droite, face à l'entrée ; elle brille doucement tant qu'on ne l'a pas lue : son texte est dans `room.notice` (site.json), son image dans les textures (`notice`). Au bout de la chaîne, dans l'allée des urinoirs, un papier plié (« Open ») parle de U=U : son texte est dans `room.note`. Dans la cabine du milieu du bloc, un téléphone est posé près du papier : « Take » fait disparaître la ligne. Trois verres de bière traînent (`glasses`). La porte à côté du rideau se force par à-coups (« Force », `SECRET`) : elle mène à la salle de « Buried » (`src/scripts/room-beyond.ts`, la sculpture dans `room-statue.ts`, les verres dans `room-glass.ts`, matières dans `buried.jpg`). On y reste le temps de son extrait (`room.beyond`), où la fumée monte peu à peu : discrète jusqu'à 29 s, épaisse de 30 à 50, puis le noir (`live` et `dusk`) ; puis on revient aux toilettes : leurs cinq minutes et leur musique s'étaient mises en pause, et reprennent là où elles en étaient. Repasser entre les rideaux noirs ramène aussi aux toilettes, sans rien toucher. Un urinoir a une chasse qui marche (`AISLE.flush`).
- **Tâches secrètes :** `room-tasks.ts`. Rien ne les annonce, seuls de petits mots apparaissent de près (`room.words`). 1. La cabine `acab` est en désordre et taguée. En regardant le sol : « Pick up », « Roll up », « Tidy ». Le tag du mur du fond ne s'efface jamais. Sur la cloison : « Spray », lettre par lettre, pour un deuxième ACAB, puis « Scrub » trois fois pour l'effacer. Une fois rangé, on peut tout resalir (« Kick », « Unroll », « Throw »). Tout ranger ou finir le deuxième tag compte comme fait. 2. Dans la cabine `sit`, porte fermée puis « Lock » : « Sit », trois « Push », « Wipe », « Flush » (l'eau est brune jusqu'à la chasse). « Open » ne revient qu'après la chasse. La fin, une seule fois (`room-finale.ts`) : la cabine `sit` et le téléphone d'abord, dans l'ordre qu'on veut, puis les bougies. Tant que les deux premiers ne sont pas faits, la porte de la personne de dos, une fois refermée, reste verrouillée (`later`). La dernière bougie soufflée lance tout : on ne marche plus, on est tiré en arrière tout le long du couloir, la lumière saute (`DIPS`, jamais plus de trois fois par seconde), les portes claquent (`BEAT`), le noir avance depuis le fond (`DARK`). Dans le noir, un faux calme (`HUSH`) : le rideau violet se déchire, deux yeux s'allument, la lumière meurt et un dobermann fonce sur le visiteur, à peine éclairé (`room-dog.ts`, sculpté par `tools/dog`, la voix d'un vrai chien dans `dog.m4a`). Les néons reviennent ensuite un par un (`BACK`). Animations réduites : ni éclats, ni chien, un lent fondu au noir et retour. Trois petits objets sous la montre montrent où on en est (`items` dans `enter.astro`, `quest` dans `room-tasks.ts`) ; la bougie est à moitié éclairée dès qu'on a vu la personne, et appelle quand c'est son tour. Le tag ACAB ne compte pas pour la fin. À part : quelques préservatifs et emballages par terre dans la cabine `traces` (`room-traces.ts`), sans rien à y faire. Dans la cabine `kiss`, deux personnes s'embrassent (`room-kiss.ts`) ; la porte se referme aussitôt ouverte (`slam`) et reste verrouillée le temps de charger `kiss.bin` et `kiss.webp`. Les corps, cheveux et vêtements viennent de MakeHuman (CC0, paquet npm `ara3d-data`), habillés et posés par les scripts de `tools/kiss`. L'espresso martini (`room-traces.ts`, dans la cabine `traces`) se boit en trois gorgées : « Drink ». Le téléphone (`room-phone.ts`) : une fois la ligne prise, « Pick up », « Unlock », un code (`room.phone.code`, ACAB en chiffres, gravé aussi dans la cabine `plain` ; changer l'un oblige à redessiner l'autre dans `room-build.ts`), puis la vidéo `src/assets/room/phone.mp4` ; sans ce fichier, on ne peut pas ramasser le téléphone. À la fin, il se repose tout seul, et la vue reste trouble et ondule un peu pendant trente secondes (`DAZE` dans `room.ts`) ; « Drink » au lavabo rond, qui remplace alors « Wash », l'éclaircit aussitôt. Le nom affiché sur le reel : `room.phone.by`. La personne de dos partie, sa cabine change (`room-altar.ts`) : cercle de charbon, bougies rouges et t-shirt pendu ; « Blow » les éteint deux par deux. « Pee » aux cinq urinoirs de gauche, puis « Flush » ; « Wash » au lavabo rond. Dans la cabine `sit`, « Use me » est écrit au mur ; une fois la chasse tirée et la porte déverrouillée, un cochon sort de la cuvette avec son cri en lettres de manga et la garde jusqu'à la fin (`room-pig.ts`). Tout revient à neuf à la visite suivante.
- **Plan :** `src/scripts/room-map.ts`, en mètres : cabines ouvertes, enceintes, et le mélange (`levels`) : 2, 3 et 4 toujours superposées, à égalité au milieu des trois ; la 1 seulement de près.
- **Dessin et lumière :** `room-build.ts`, avec les textures de `src/assets/room/room.png`. Marche, son et timer : `room.ts`. La bibliothèque `three` n'est chargée que sur cette page.

### Ajouter un morceau

- MP3 : le déposer de la même façon dans `public/audio` (25 Mo au maximum), puis ajouter à l'œuvre `"audio": "nom.mp3"`. Le lien « Audio trailer » apparaît sur la page de l’œuvre dès que le fichier est là.
- SoundCloud : mettre l'adresse de la playlist dans `playlist`. Pour afficher le lecteur SoundCloud directement dans la page de l'œuvre (comme Selected Sets), mettre en plus l'adresse `src` du code d'intégration SoundCloud dans `embed`.

## Hébergement (Cloudflare)

Worker `fakemoss`, relié à ce dépôt. Commande de build : `npm run build`. Commande de déploiement : `npx wrangler deploy`. Variable de build : `NODE_VERSION` = `22.24.0`.

- Après une fusion dans `main`, il n'y a rien à relancer : Cloudflare reconstruit le site et le met en ligne automatiquement.
- Si le site ne se met pas à jour, regarder l'icône à côté du dernier commit de `main` sur GitHub. Croix rouge : la construction a échoué et l'ancienne version reste en ligne. Lire l'erreur et relancer depuis les builds du Worker `fakemoss` sur Cloudflare.

L'adresse provisoire en `workers.dev` n'est pas indexée par Google (voir `public/_headers`). Le site est en ligne sur `fakemoss.com` et `www.fakemoss.com` (réglages du Worker, **Domains & Routes**) ; l'adresse de référence pour Google est `fakemoss.com`.

## Référencement

- Ajouter `fakemoss.com` dans [Google Search Console](https://search.google.com/search-console) et y envoyer `https://fakemoss.com/sitemap-index.xml`.
- Mettre le lien du site sur Instagram, SoundCloud, Bandcamp, Resident Advisor…

## Travailler sur le code

```sh
npm install
npm run dev      # http://localhost:4321
npm run check    # vérifie le code
npm run build    # construit le site dans dist/
```
