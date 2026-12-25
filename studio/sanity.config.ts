import { defineConfig } from 'sanity';
import { structureTool, type StructureResolver } from 'sanity/structure';
import cms from '../cms.json';
import { schemaTypes } from './schemas';

const SINGLETONS = ['settings', 'biography'];

const structure: StructureResolver = (S) => {
  const single = (type: string, title: string) => S.listItem().id(type).title(title).child(S.document().schemaType(type).documentId(type).title(title));
  const list = (type: string, title: string, field: string) =>
    S.listItem().id(type).title(title).child(S.documentTypeList(type).title(title).defaultOrdering([{ field, direction: 'asc' }]));
  return S.list().title('Site Fake Moss').items([
    list('work', 'Œuvres', 'order'),
    list('upcoming', 'Dates à venir', 'startDate'),
    list('press', 'Presse', 'order'),
    S.divider(),
    single('biography', 'Biographie'),
    list('mentor', 'Mentors', 'order'),
    list('influence', 'Influences', 'order'),
    S.divider(),
    single('settings', 'Réglages du site')
  ]);
};

export default defineConfig({
  name: 'default',
  title: 'Fake Moss',
  projectId: cms.projectId,
  dataset: cms.dataset,
  plugins: [structureTool({ structure })],
  schema: {
    types: schemaTypes,
    templates: (all) => all.filter((t) => !SINGLETONS.includes(t.schemaType))
  },
  document: {
    actions: (all, { schemaType }) => (SINGLETONS.includes(schemaType) ? all.filter(({ action }) => !['delete', 'duplicate', 'unpublish'].includes(action ?? '')) : all)
  }
});
