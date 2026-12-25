// Tout le contenu du site vient de src/content/site.json.
import type { ImageMetadata } from 'astro';
import content from '../content/site.json';

export interface Link { label: string; url?: string }
export interface Image { file: string; alt?: string; credit?: string }
export interface Work {
  title: string; slug: string; group: 'previous' | 'collaboration'; year?: string; explicit?: boolean;
  facts?: string[]; text?: string; description?: string; presentations?: Link[]; link?: Link;
  events?: { date: string; name: string; lines?: string }[];
  image?: Image; audio?: string; playlist?: string; tracks?: string[];
}
export interface Upcoming { dateLabel: string; startDate: string; confirmed?: boolean; title: string; place?: string; city?: string; url?: string }
export interface Site {
  settings: { artistName: string; realName: string; seoTitle: string; seoDescription: string; email?: string; bookingEmail?: string; socials?: Link[] };
  works: Work[];
  upcoming: Upcoming[];
  biography: { text: string; image?: Image };
}

const photos = import.meta.glob<{ default: ImageMetadata }>('../photos/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG}', { eager: true });

/** Photo de src/photos, à partir de son nom de fichier. */
export const photo = ({ file }: Image) => {
  const found = photos[`../photos/${file}`];
  if (!found) throw new Error(`Photo introuvable : src/photos/${file}`);
  return found.default;
};

/** Les dates passées ne sont plus affichées. */
export const getSite = async (): Promise<Site> => {
  const site = content as unknown as Site;
  const today = new Date().toISOString().slice(0, 10);
  return { ...site, upcoming: site.upcoming.filter((u) => u.startDate >= today) };
};

export const paragraphs = (text = '') => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
export const summary = (text = '', max = 155) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : flat.slice(0, flat.lastIndexOf(' ', max)).replace(/[\s,;:.–—-]+$/, '') + '…';
};
