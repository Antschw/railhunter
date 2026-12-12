import type { AppManifest } from '@antschw/schwager-app-api';

/** Route manifest contributed by RailHunter to the schwager.fr host router. */
export const RAILHUNTER_MANIFEST: AppManifest = {
  code: 'railhunter',
  path: 'apps/railhunter',
  // Relative to the railhunter scope: the host translates it with the application code as scope.
  titleKey: 'title',
  layout: 'immersive',
  // Another entry point, so that the page stays out of the host's initial bundle.
  loadComponent: () => import('@antschw/railhunter/page').then((m) => m.RailhunterPage),
};
