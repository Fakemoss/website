import { defineArrayMember, defineField, defineType } from 'sanity';

const BLANK_LINE = 'Laisser une ligne vide entre deux paragraphes.';
const order = defineField({ name: 'order', title: 'Ordre', type: 'number', description: 'Le plus petit nombre apparaît en premier.', initialValue: 100 });
const photo = defineField({
  name: 'image', title: 'Photo', type: 'image', options: { hotspot: true },
  fields: [
    defineField({ name: 'alt', title: 'Description de la photo', type: 'string', description: 'En anglais. Lue par Google et par les personnes aveugles.' }),
    defineField({ name: 'credit', title: 'Crédit photo', type: 'string' })
  ]
});

const linkItem = defineType({
  name: 'linkItem', title: 'Ligne', type: 'object',
  fields: [
    defineField({ name: 'label', title: 'Texte', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'url', title: 'Lien (facultatif)', type: 'url' })
  ]
});

const eventItem = defineType({
  name: 'eventItem', title: 'Événement', type: 'object',
  fields: [
    defineField({ name: 'date', title: 'Date', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'name', title: 'Nom', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'lines', title: 'Détails', type: 'text', rows: 6, description: 'Une information par ligne : lieu, musique, performance…' })
  ],
  preview: { select: { title: 'name', subtitle: 'date' } }
});

const work = defineType({
  name: 'work', title: 'Œuvre', type: 'document',
  groups: [{ name: 'main', title: 'Principal', default: true }, { name: 'media', title: 'Photo et son' }, { name: 'more', title: 'Dates et liens' }],
  fields: [
    defineField({ name: 'title', title: 'Titre', type: 'string', group: 'main', validation: (r) => r.required() }),
    defineField({ name: 'slug', title: 'Adresse de la page', type: 'slug', group: 'main', options: { source: 'title', maxLength: 80 }, description: 'Ne plus la changer une fois la page en ligne : les liens existants seraient cassés.', validation: (r) => r.required() }),
    defineField({ name: 'group', title: 'Rubrique', type: 'string', group: 'main', options: { layout: 'radio', list: [{ title: 'Liste principale', value: 'previous' }, { title: 'Collaborations (menu dépliant)', value: 'collaboration' }] }, initialValue: 'previous', validation: (r) => r.required() }),
    defineField({ name: 'year', title: 'Année', type: 'string', group: 'main', description: 'Par exemple « 2026 » ou « 2025 – ongoing ».', validation: (r) => r.required() }),
    defineField({ ...order, group: 'main' }),
    defineField({ name: 'facts', title: 'Fiche', type: 'array', group: 'main', of: [defineArrayMember({ type: 'string' })], description: 'Une ligne par information, par exemple « Format: Performance ».' }),
    defineField({ name: 'text', title: 'Texte', type: 'text', rows: 16, group: 'main', description: BLANK_LINE }),
    defineField({ ...photo, group: 'media' }),
    defineField({ name: 'audio', title: 'Fichier MP3', type: 'file', group: 'media', options: { accept: 'audio/mpeg,.mp3' }, description: 'Lu directement sur le site. Le fichier peut être téléchargé par les visiteurs : préférer un extrait.' }),
    defineField({ name: 'playlist', title: 'Playlist SoundCloud', type: 'url', group: 'media', description: 'Adresse publique de la playlist. Un bouton « Listen on SoundCloud » apparaît alors sur le site.', validation: (r) => r.uri({ scheme: ['https'] }).custom((v) => !v || v.startsWith('https://soundcloud.com/') || 'L’adresse doit commencer par https://soundcloud.com/') }),
    defineField({ name: 'tracks', title: 'Titres de la playlist', type: 'array', group: 'media', of: [defineArrayMember({ type: 'string' })], description: 'Un titre par ligne, affiché en texte sur la page pour Google. À compléter quand la playlist change.' }),
    defineField({ name: 'explicit', title: 'Contenu explicite (18+)', type: 'boolean', group: 'media', initialValue: false }),
    defineField({ name: 'presentations', title: 'Présentations passées', type: 'array', group: 'more', of: [defineArrayMember({ type: 'linkItem' })] }),
    defineField({ name: 'link', title: 'Lien principal', type: 'linkItem', group: 'more', description: 'Vidéo, page du projet…' }),
    defineField({ name: 'events', title: 'Événements', type: 'array', group: 'more', of: [defineArrayMember({ type: 'eventItem' })], description: 'Pour une série comme Apolemia.' })
  ],
  preview: { select: { title: 'title', subtitle: 'year', media: 'image' } }
});

const upcoming = defineType({
  name: 'upcoming', title: 'Date à venir', type: 'document',
  fields: [
    defineField({ name: 'title', title: 'Événement', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'dateLabel', title: 'Date affichée', type: 'string', description: 'Par exemple « 05.02.2027 ».', validation: (r) => r.required() }),
    defineField({ name: 'startDate', title: 'Date exacte', type: 'date', description: 'Une fois passée, la date disparaît du site à la publication suivante.', validation: (r) => r.required() }),
    defineField({ name: 'confirmed', title: 'Date confirmée', type: 'boolean', initialValue: true, description: 'Seules les dates confirmées sont annoncées à Google comme événements.' }),
    defineField({ name: 'place', title: 'Lieu', type: 'string' }),
    defineField({ name: 'city', title: 'Ville', type: 'string' }),
    defineField({ name: 'url', title: 'Lien', type: 'url' })
  ],
  preview: { select: { title: 'title', subtitle: 'dateLabel' } }
});

const press = defineType({
  name: 'press', title: 'Article', type: 'document',
  fields: [
    defineField({ name: 'title', title: 'Titre', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'source', title: 'Média et date', type: 'string' }),
    defineField({ name: 'url', title: 'Lien', type: 'url' }),
    order
  ],
  preview: { select: { title: 'title', subtitle: 'source' } }
});

const biography = defineType({
  name: 'biography', title: 'Biographie', type: 'document',
  fields: [defineField({ name: 'text', title: 'Texte', type: 'text', rows: 24, description: BLANK_LINE, validation: (r) => r.required() }), photo],
  preview: { prepare: () => ({ title: 'Biographie' }) }
});

const mentor = defineType({
  name: 'mentor', title: 'Mentor', type: 'document',
  fields: [
    defineField({ name: 'name', title: 'Nom', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'text', title: 'Texte', type: 'text', rows: 10, description: BLANK_LINE }),
    order
  ],
  preview: { select: { title: 'name' } }
});

const influence = defineType({
  name: 'influence', title: 'Influence', type: 'document',
  fields: [
    defineField({ name: 'name', title: 'Nom', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'items', title: 'Références', type: 'array', of: [defineArrayMember({ type: 'linkItem' })] }),
    order
  ],
  preview: { select: { title: 'name' } }
});

const settings = defineType({
  name: 'settings', title: 'Réglages du site', type: 'document',
  fields: [
    defineField({ name: 'artistName', title: 'Nom de scène', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'realName', title: 'Nom', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'tagline', title: 'Phrase d’accueil', type: 'text', rows: 3, validation: (r) => r.required() }),
    defineField({ name: 'email', title: 'E-mail de contact', type: 'string', validation: (r) => r.email() }),
    defineField({ name: 'socials', title: 'Réseaux et plateformes', type: 'array', of: [defineArrayMember({ type: 'linkItem' })], description: 'Instagram, SoundCloud, Bandcamp, Spotify… Important pour le référencement.' }),
    defineField({ name: 'seoTitle', title: 'Titre dans Google', type: 'string', validation: (r) => [r.required(), r.max(65).warning('Google coupe au-delà de 65 caractères environ.')] }),
    defineField({ name: 'seoDescription', title: 'Description dans Google', type: 'text', rows: 3, validation: (r) => [r.required(), r.max(165).warning('Google coupe au-delà de 165 caractères environ.')] })
  ],
  preview: { prepare: () => ({ title: 'Réglages du site' }) }
});

export const schemaTypes = [linkItem, eventItem, work, upcoming, press, biography, mentor, influence, settings];
