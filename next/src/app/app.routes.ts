import { Routes } from '@angular/router';
import { PageComponent } from './page';
import { NotFoundComponent } from './not-found';
import { PAGE_SLUGS } from './content';

export const routes: Routes = [
  { path: '', component: PageComponent, data: { slug: 'home' } },
  { path: 'projects/:slug', component: PageComponent },
  ...PAGE_SLUGS.map(slug => ({ path: slug, component: PageComponent, data: { slug } })),
  // Menu destinations with no page of their own; the header's project grid covers them.
  { path: 'projects', component: PageComponent, data: { slug: 'projects' } },
  { path: 'collections', component: PageComponent, data: { slug: 'collections' } },
  { path: '404', component: NotFoundComponent },
  { path: '**', component: NotFoundComponent },
];
