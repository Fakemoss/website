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
export interface Site {
  settings: { artistName: string; realName: string; seoTitle: string; seoDescription: string; email?: string; bookingEmail?: string; socials?: Link[] };
  works: Work[];
  releases: Link[];
  upcoming: Upcoming[];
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

/** Rien ne s'affiche tant qu'une photo n'est pas déposée. Les dates passées ne sont plus affichées. */
export const getSite = async (): Promise<Site> => {
  const site = content as unknown as Site;
  const today = new Date().toISOString().slice(0, 10);
  const ready = <T extends { image?: Image }>(item: T): T => (item.image && !find(Object.keys(photos), item.image.file) ? { ...item, image: undefined } : item);
  return { ...site, works: site.works.map(ready), biography: ready(site.biography), upcoming: site.upcoming.filter((u) => u.startDate >= today) };
};

export interface Gig { date: string; day: string; name: string; lines: string[]; past: boolean; url?: string; flyer?: ImageMetadata }

const flyers = import.meta.glob<{ default: ImageMetadata }>('../flyers/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG}', { eager: true });

/** L'Agenda : les soirées passées (`events` des œuvres), puis les dates de `upcoming`, de la plus ancienne à la plus lointaine. Le flyer est le fichier de src/flyers qui commence par la date (2027-01-30.jpg). */
export const agenda = (): Gig[] => {
  const { works, upcoming } = content as unknown as Site;
  const today = new Date().toISOString().slice(0, 10);
  const dates = upcoming.map(({ dateLabel, startDate, title, place, url }) => {
    // « Gloom Club at Recyclart, Brussels » : le nom avant `place`, le lieu à partir de `place`.
    const at = place ? title.indexOf(place) : -1;
    const name = title.slice(0, Math.max(at, 0)).replace(/(\s+at|,)?\s*$/, '');
    return { date: dateLabel, day: startDate, name: name || title, lines: name ? [title.slice(at)] : [], url };
  });
  const events = works.flatMap((w) => w.events ?? []).filter((e) => !e.date.includes('upcoming')).map((e) => {
    const [place, ...rest] = (e.lines ?? '').split('\n').filter(Boolean);
    const day = e.date.match(/(\d{2})\.(\d{2})\.(\d{4})/)?.slice(1).reverse().join('-') ?? '';
    return { date: e.date, day, name: e.name, lines: [place, rest.find((l) => l.startsWith('Music'))].filter((l) => l !== undefined), url: undefined };
  });
  return [...events.filter((e) => !dates.some((d) => d.day === e.day)), ...dates]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((g) => ({ ...g, past: g.day < today, flyer: Object.entries(flyers).find(([file]) => g.day && file.split('/').at(-1)!.startsWith(g.day))?.[1].default }));
};

/** Lien dans un texte : [mot](https://adresse). */
export const LINK = /\[([^\]]+)\]\((https?:[^)\s]+)\)/g;

export const paragraphs = (text = '') => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
export const summary = (text = '', max = 155) => {
  const flat = text.replace(LINK, '$1').replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : flat.slice(0, flat.lastIndexOf(' ', max)).replace(/[\s,;:.–—-]+$/, '') + '…';
};
