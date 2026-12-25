// Données structurées lues par Google (schema.org).
import type { Site, Upcoming, Work } from './content';

export const ARTIST_ID = 'https://fakemoss.com/#artist';

export const artist = ({ settings }: Site) => ({
  '@type': 'Person',
  '@id': ARTIST_ID,
  name: settings.artistName,
  alternateName: settings.realName,
  url: 'https://fakemoss.com/',
  description: settings.seoDescription,
  jobTitle: ['Music producer', 'DJ', 'Promoter'],
  homeLocation: { '@type': 'City', name: 'Brussels' },
  ...(settings.email ? { email: settings.email } : {}),
  ...(settings.socials?.length ? { sameAs: settings.socials.map((s) => s.url) } : {})
});

export const website = ({ settings }: Site) => ({
  '@type': 'WebSite',
  name: settings.artistName,
  alternateName: settings.realName,
  url: 'https://fakemoss.com/',
  about: { '@id': ARTIST_ID }
});

export const event = (u: Upcoming) => ({
  '@type': 'MusicEvent',
  name: u.title,
  startDate: u.startDate,
  eventStatus: 'https://schema.org/EventScheduled',
  location: { '@type': 'Place', name: u.place ?? u.city, address: u.city },
  performer: { '@id': ARTIST_ID },
  ...(u.url ? { url: u.url } : {})
});

export const work = (w: Work, url: string, description: string) => ({
  '@type': 'CreativeWork',
  name: w.title,
  url,
  description,
  dateCreated: w.year?.match(/\d{4}/)?.[0],
  contributor: { '@id': ARTIST_ID },
  ...(w.image ? { image: w.image.url } : {}),
  ...(w.playlist ? { sameAs: w.playlist } : {})
});
