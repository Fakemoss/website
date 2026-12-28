import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://fakemoss.com',
  trailingSlash: 'always',
  // Mise en page incluse dans chaque page : elle ne peut pas manquer pendant une mise en ligne.
  build: { inlineStylesheets: 'always' },
  integrations: [sitemap({ filter: (page) => !/\/(rest|enter)\/$/.test(page) })]
});
