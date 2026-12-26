// Tout le contenu du site vient de src/content/site.json.
import { readdirSync } from 'node:fs';
import type { ImageMetadata } from 'astro';
import content from '../content/site.json';

export interface Link { label: string; url?: string }
export interface Image { file: string; alt?: string; credit?: string }
export interface Work {
  title: string; slug: string; group: 'previous' | 'collaboration'; year?: string; explicit?: boolean;
  facts?: string[]; text?: string; description?: string; presentations?: Link[]; link?: Link;
  events?: { date: string; name: string; lines?: string }[];
  image?: Image; audio?: string; audioLabel?: string; playlist?: string; tracksLabel?: string; tracks?: Link[];
}
export interface Upcoming { dateLabel: string; startDate: string; confirmed?: boolean; title: string; place?: string; city?: string; url?: string }
export interface Gig { dateLabel: string; startDate: string; title: string; url?: string }
export interface Site {
  settings: { artistName: string; realName: string; seoTitle: string; seoDescription: string; email?: string; bookingEmail?: string; socials?: Link[] };
  works: Work[];
  releases: Link[];
  upcoming: Upcoming[];
  past: Gig[];
  biography: { text: string; image?: Image };
}

const photos = import.meta.glob<{ default: ImageMetadata }>('../photos/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG}', { eager: true });

// Espaces, tirets et majuscules d'un nom de fichier ne comptent pas.
const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const find = (names: string[], file: string) => {
  const found = names.find((name) => plain(name.split('/').at(-1)!) === plain(file));
  if (!found) console.warn(`Fichier pas encore déposé : ${file}`);
  return found;
};

/** Photo de src/photos, à partir de son nom de fichier. */
export const photo = ({ file }: Image) => photos[find(Object.keys(photos), file)!].default;
export const photoPath = ({ file }: Image) => find(Object.keys(photos), file)!.replace('../', 'src/');

/** Adresse d'un MP3 de public/audio. */
export const audio = (file: string) => {
  const found = find(readdirSync('public/audio'), file);
  return found && `/audio/${encodeURIComponent(found)}`;
};

/** Dates passées, la plus récente d'abord : les événements des projets et les dates de `upcoming` déjà passées. */
const pastGigs = ({ works, upcoming }: Site, today: string): Gig[] => {
  const events = works.flatMap((w) => w.events ?? []).filter((e) => !e.date.includes('upcoming')).map((e) => {
    // « 14 – 15.03.2026 » : le dernier jour sert au tri.
    const startDate = e.date.match(/(\d{2})\.(\d{2})\.(\d{4})/)?.slice(1).reverse().join('-') ?? '';
    const place = (e.lines ?? '').split('\n')[0].replace(/^Performance curation\. /, '');
    return { dateLabel: e.date, startDate, title: [e.name, place].filter(Boolean).join(', ') };
  });
  return [...events, ...upcoming.filter((u) => !events.some((e) => e.startDate === u.startDate))]
    .filter((g) => g.startDate < today)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
};

/** Rien ne s'affiche tant qu'une photo n'est pas déposée. Une date passée quitte `upcoming` pour `past`. */
export const getSite = async (): Promise<Site> => {
  const site = content as unknown as Site;
  const today = new Date().toISOString().slice(0, 10);
  const ready = <T extends { image?: Image }>(item: T): T => (item.image && !find(Object.keys(photos), item.image.file) ? { ...item, image: undefined } : item);
  return { ...site, works: site.works.map(ready), biography: ready(site.biography), upcoming: site.upcoming.filter((u) => u.startDate >= today), past: pastGigs(site, today) };
};

/** Lien dans un texte : [mot](https://adresse). */
export const LINK = /\[([^\]]+)\]\((https?:[^)\s]+)\)/g;

export const paragraphs = (text = '') => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
export const summary = (text = '', max = 155) => {
  const flat = text.replace(LINK, '$1').replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : flat.slice(0, flat.lastIndexOf(' ', max)).replace(/[\s,;:.–—-]+$/, '') + '…';
};
