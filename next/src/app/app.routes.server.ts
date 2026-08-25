import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: 'projects/:slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () => [{ slug: 'arca' }],
  },
  {
    path: ':slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () => [{ slug: 'eat-drink' }],
  },
];
