import { Routes } from '@angular/router';
import { PageComponent } from './page';

/** Literal routes the old app declared, in the same order. */
export const LITERAL_ROUTES = [
  'about', 'clients', 'contact', 'projects', 'collections', 'eat-drink', 'spaces',
];

export const routes: Routes = [
  { path: '', component: PageComponent, data: { slug: 'home' } },
  { path: 'projects/:slug', component: PageComponent },
  ...LITERAL_ROUTES.map(path => ({ path, component: PageComponent, data: { slug: path } })),
];
