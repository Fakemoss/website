// Prépare le premier import dans Sanity à partir de src/content/site.json.
import { readFileSync, writeFileSync } from 'node:fs';

const site = JSON.parse(readFileSync(new URL('../src/content/site.json', import.meta.url), 'utf8'));
const keyed = (list = [], _type) => list.map((item, i) => ({ _key: `k${i}`, _type, ...item }));
const numbered = (list, type) => list.map((item, i) => ({ _id: `${type}-${i + 1}`, _type: type, ...item }));

const documents = [
  { _id: 'settings', _type: 'settings', ...site.settings, socials: keyed(site.settings.socials, 'linkItem') },
  { _id: 'biography', _type: 'biography', ...site.biography },
  ...site.works.map(({ slug, link, ...work }) => ({
    _id: `work-${slug}`, _type: 'work', ...work,
    slug: { _type: 'slug', current: slug },
    ...(link ? { link: { _type: 'linkItem', ...link } } : {}),
    presentations: keyed(work.presentations, 'linkItem'),
    events: keyed(work.events, 'eventItem')
  })),
  ...numbered(site.upcoming, 'upcoming'),
  ...numbered(site.mentors, 'mentor'),
  ...numbered(site.influences, 'influence').map((i) => ({ ...i, items: keyed(i.items, 'linkItem') })),
  ...numbered(site.press, 'press')
];
writeFileSync(new URL('seed.ndjson', import.meta.url), documents.map((d) => JSON.stringify(d)).join('\n') + '\n');
console.log(`${documents.length} documents prêts à importer.`);
