// Premier contenu de Sanity, préparé à partir de src/content/site.json.
import site from '../src/content/site.json';

const keyed = (list: object[] = [], _type: string) => list.map((item, i) => ({ _key: `k${i}`, _type, ...item }));

interface Doc { _id: string; _type: string; [field: string]: unknown }

export const documents: Doc[] = [
  { _id: 'settings', _type: 'settings', ...site.settings, socials: keyed(site.settings.socials, 'linkItem') },
  { _id: 'biography', _type: 'biography', ...site.biography },
  ...site.works.map(({ slug, link, ...work }) => ({
    _id: `work-${slug}`, _type: 'work', ...work,
    slug: { _type: 'slug', current: slug },
    ...(link ? { link: { _type: 'linkItem', ...link } } : {}),
    presentations: keyed(work.presentations, 'linkItem'),
    events: keyed(work.events, 'eventItem')
  })),
  ...site.upcoming.map((item, i) => ({ _id: `upcoming-${i + 1}`, _type: 'upcoming', ...item }))
];
