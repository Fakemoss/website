import { defineConfig } from 'sanity';
import { structureTool, type StructureResolver } from 'sanity/structure';
import cms from '../cms.json';
import { ImportTool } from './ImportTool';
import { schemaTypes } from './schemas';

const SINGLETONS = ['settings', 'biography'];

const structure: StructureResolver = (S) => {
  const single = (type: string, title: string) => S.listItem().id(type).title(title).child(S.document().schemaType(type).documentId(type).title(title));
  const list = (type: string, title: string, field: string) =>
    S.listItem().id(type).title(title).child(S.documentTypeList(type).title(title).defaultOrdering([{ field, direction: 'asc' }]));
  return S.list().title('Site Fake Moss').items([
    list('work', 'Œuvres', 'order'),
    list('upcoming', 'Dates à venir', 'startDate'),
    S.divider(),
    single('biography', 'Biographie'),
    single('settings', 'Réglages du site')
  ]);
};

export default defineConfig({
  name: 'default',
  title: 'Fake Moss',
  basePath: '/studio',
  projectId: cms.projectId,
  dataset: cms.dataset,
  plugins: [structureTool({ structure, title: 'Contenu' })],
  tools: (all) => [...all, { name: 'import', title: 'Import', component: ImportTool }],
  schema: {
    types: schemaTypes,
    templates: (all) => all.filter((t) => !SINGLETONS.includes(t.schemaType))
  },
  document: {
    actions: (all, { schemaType }) => (SINGLETONS.includes(schemaType) ? all.filter(({ action }) => !['delete', 'duplicate', 'unpublish'].includes(action ?? '')) : all)
  }
});
