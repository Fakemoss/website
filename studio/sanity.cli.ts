import { defineCliConfig } from 'sanity/cli';
import cms from '../cms.json';

export default defineCliConfig({
  api: { projectId: cms.projectId, dataset: cms.dataset },
  project: { basePath: '/studio' }
});
