// Tout le contenu du site vient de src/content/site.json.
import type { ConsoleWords } from '../scripts/arcade';
import { readdirSync } from 'node:fs';
import type { ImageMetadata } from 'astro';
import content from '../content/site.json';

/** « Tips » : les indices, puis toutes les réponses (`full`). `mark` : la marque dessinée sur le plan. */
export interface Tips {
  link: string; close: string; map: string; spots: { name: string; text: string }[]; more: string[];
  full: { link: string; back: string; map: string; after?: { label: string; url: string; text: string }; credit?: { text: string; label: string; url: string }; groups: { name: string; text?: string[]; spots?: { name: string; text: string }[]; marks?: { mark: 'beer' | 'butts'; text: string }[] }[] };
}
export interface Link { label: string; url?: string }
export interface Image { file: string; alt?: string; credit?: string; /** Voile de la couleur du fond, 0.25 par défaut, moins pour une photo très sombre. */ veil?: number; /** Partie gardée au recadrage en 3:4 : « gauche-droite haut-bas », 50% 50% par défaut. */ focus?: string; /** Photos suivantes : un clic retourne la photo et montre la suivante. */ more?: Image[] }
export interface Work {
  title: string; slug: string; group: 'previous' | 'collaboration'; year?: string; explicit?: boolean;
  facts?: string[]; text?: string; description?: string; presentations?: Link[]; link?: Link;
  events?: { date: string; name: string; lines?: string }[];
  image?: Image; audio?: string; playlist?: string; embed?: string; tracksLabel?: string; tracks?: Link[]; upcoming?: string[];
}
export interface Upcoming { dateLabel: string; startDate: string; confirmed?: boolean; title: string; place?: string; city?: string; url?: string }
export interface Gig { dateLabel: string; title: string; url?: string }
export interface Site {
  settings: { artistName: string; realName: string; seoTitle: string; seoDescription: string; email?: string; bookingEmail?: string; socials?: Link[] };
  works: Work[];
  releases: Link[];
  upcoming: Upcoming[];
  past: Gig[];
  biography: { text: string; image?: Image };
  warning: { name: string; text: string; yes: string; no: string };
  room: { name: string; text: string; yes: string; loading: string; no: string; link: string; tips: Tips; leave: string; flyer: string; exit: { text: string; yes: string; no: string; again: string }; hint: string; hintTouch: string; lesson: { look: string; walk: string; tap: string; click: string }; thirst: string; need: string; taste: string; plug: string; sick: string; peels: { kiosk: string; suso: string; star: string }; key: string; error: string; alt: string; beyond: string; drive?: string; quest: string; slips: string[]; words: { open: string; close: string; locked: string; help: string; give: string; flush: string; read: string; note: string; take: string; force: string; again: string; harder: string; almost: string; kick: string; unroll: string; throw: string; spray: string; rip: string; peel: string; look: string; sit: string; up: string; knock: string; dry: string; fill: string; plug: string; unplug: string; push: string; wipe: string; pee: string; wash: string; blow: string; drink: string; smoke: string; unlock: string; turn: string; pick: string; roll: string; tidy: string; scrub: string }; note: { title: string; by: string; text: string[]; note: string }; notice: { title: string; by: string; lines: string[]; text: string[]; note: string }; phone: { code: string; hint: string; unlock: string; play: string; down: string; erase: string; by: string; next: string; title: string; last: string }; console: { name: string } & ConsoleWords; minutes: number; flush: string; tracks: string[] };
  rest: { name: string; audio: string; title: string; intro: string[]; question: string; yes: string; no: string; hint: string; accepted: string; angry: Record<string, string[]>; refused: string; end: string[]; error: string };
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

/** Rien ne s'affiche tant qu'une photo n'est pas déposée. Une date passée quitte `upcoming` pour rejoindre `past`, la plus récente d'abord. */
export const getSite = async (): Promise<Site> => {
  const site = content as unknown as Site;
  const today = new Date().toISOString().slice(0, 10);
  const there = ({ file }: Image) => !!find(Object.keys(photos), file);
  const ready = <T extends { image?: Image }>(item: T): T => (item.image ? { ...item, image: there(item.image) ? { ...item.image, more: item.image.more?.filter(there) } : undefined } : item);
  const past = site.upcoming.filter((u) => u.startDate < today).sort((a, b) => b.startDate.localeCompare(a.startDate));
  return { ...site, works: site.works.map((w) => ({ ...ready(w), upcoming: w.upcoming?.filter((d) => d.slice(0, 10).split('.').reverse().join('-') >= today) })), biography: ready(site.biography), upcoming: site.upcoming.filter((u) => u.startDate >= today), past: [...past, ...site.past] };
};

/** Lien dans un texte : [mot](https://adresse). */
export const LINK = /\[([^\]]+)\]\((https?:[^)\s]+)\)/g;

export const paragraphs = (text = '') => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
export const summary = (text = '', max = 155) => {
  const flat = text.replace(LINK, '$1').replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : flat.slice(0, flat.lastIndexOf(' ', max)).replace(/[\s,;:.–—-]+$/, '') + '…';
};
