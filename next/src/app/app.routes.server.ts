import { RenderMode, ServerRoute } from '@angular/ssr';
import { LITERAL_ROUTES } from './app.routes';

const SOURCE = 'https://www.krescentcarasso.com/wp-json/wp/v2/pages';

/** Pages that are not project pages, so are not reached at /projects/:slug. */
const NOT_PROJECTS = new Set([...LITERAL_ROUTES, 'home', 'home-old', 'explore', 'travel']);

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  {
    path: 'projects/:slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () => {
      const pages: { slug: string }[] = await (await fetch(SOURCE)).json();
      return pages.filter(p => !NOT_PROJECTS.has(p.slug)).map(p => ({ slug: p.slug }));
    },
  },
  ...LITERAL_ROUTES.map(path => ({ path, renderMode: RenderMode.Prerender as const })),
];
