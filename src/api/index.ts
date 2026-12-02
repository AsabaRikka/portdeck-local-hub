import { projectsApi } from './projects';
import { networkApi } from './network';
import { gitApi } from './git';

export { normalizeLocalUrl, resolveFrontendUrl, formatRelativeTime } from './client';

export const api = {
  ...projectsApi,
  ...networkApi,
  ...gitApi,
};
