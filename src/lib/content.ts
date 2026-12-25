// Tout le contenu du site passe par ici.
// cms.json, active: false : contenu local (src/content/site.json).
// cms.json, active: true : contenu publié dans Sanity.
import { createClient } from '@sanity/client';
import cms from '../../cms.json';
import local from '../content/site.json';

export interface Link { label: string; url?: string }
export interface Image { url: string; alt?: string; credit?: string; width: number; height: number }
export interface Work {
  title: string; slug: string; group: 'previous' | 'collaboration'; year: string; explicit?: boolean;
  facts?: string[]; text?: string; presentations?: Link[]; link?: Link;
  events?: { date: string; name: string; lines?: string }[];
  image?: Image; audio?: string; playlist?: string; tracks?: string[];
}
export interface Upcoming { dateLabel: string; startDate: string; confirmed?: boolean; title: string; place?: string; city?: string; url?: string }
export interface Site {
  settings: { artistName: string; realName: string; tagline: string; seoTitle: string; seoDescription: string; email?: string; socials?: Link[] };
  works: Work[];
  upcoming: Upcoming[];
  biography: { text: string; image?: Image };
  mentors: { name: string; text: string }[];
  influences: { name: string; items: Link[] }[];
  press: { title: string; url?: string; source?: string }[];
}

const IMAGE = `{ "url": asset->url, alt, credit, "width": asset->metadata.dimensions.width, "height": asset->metadata.dimensions.height }`;
const QUERY = `{
  "settings": *[_id == "settings"][0],
  "works": *[_type == "work"] | order(order asc) {
    title, "slug": slug.current, group, year, explicit, facts, text, playlist, tracks, presentations, link, events,
    "audio": audio.asset->url, "image": select(defined(image.asset) => image ${IMAGE})
  },
  "upcoming": *[_type == "upcoming"] | order(startDate asc),
  "biography": *[_id == "biography"][0] { text, "image": select(defined(image.asset) => image ${IMAGE}) },
  "mentors": *[_type == "mentor"] | order(order asc),
  "influences": *[_type == "influence"] | order(order asc),
  "press": *[_type == "press"] | order(order asc)
}`;

/** Vrai tant que Sanity n'est pas activé : cadres gris à la place des photos. */
export const demo = !cms.active;

async function load(): Promise<Site> {
  let site = local as unknown as Site;
  if (!demo) {
    const client = createClient({ projectId: cms.projectId, dataset: cms.dataset, apiVersion: '2026-12-01', useCdn: false, perspective: 'published' });
    site = await client.fetch<Site>(QUERY);
    // Mieux vaut garder la version en ligne que publier un site vide.
    if (!site.settings || !site.biography || !site.works?.length) {
      throw new Error('Sanity est vide ou incomplet : importer les textes (voir README).');
    }
  }
  const today = new Date().toISOString().slice(0, 10);
  return { ...site, upcoming: (site.upcoming ?? []).filter((u) => u.startDate >= today) };
}

let cache: Promise<Site> | undefined;
export const getSite = () => (cache ??= load());

export const paragraphs = (text = '') => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
export const summary = (text = '', max = 155) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : flat.slice(0, flat.lastIndexOf(' ', max)).replace(/[\s,;:.–—-]+$/, '') + '…';
};
