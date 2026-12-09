import { RenderMode, ServerRoute } from '@angular/ssr';
import { PAGE_SLUGS, PROJECT_SLUGS } from './content';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  {
    path: 'projects/:slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () => PROJECT_SLUGS.map(slug => ({ slug })),
  },
  ...PAGE_SLUGS.map(path => ({ path, renderMode: RenderMode.Prerender as const })),
  { path: 'projects', renderMode: RenderMode.Prerender },
  { path: 'collections', renderMode: RenderMode.Prerender },
  { path: '404', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Client },
];
