import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { combineLatest, map, shareReplay } from 'rxjs';
import { PagesService } from './pages.service';

const MENU = 'https://www.krescentcarasso.com/wp-json/wp-api-menus/v2/menus/2';

export interface MenuItem {
  title: string;
  object_slug: string;
  children?: MenuItem[];
  gridImage?: string;
}

@Injectable({ providedIn: 'root' })
export class MenuService {
  private http = inject(HttpClient);
  private pages = inject(PagesService);

  /** Children carry a grid image looked up from the page they point at. */
  items$ = combineLatest([
    this.http.get<{ items: MenuItem[] }>(MENU),
    this.pages.all(),
  ]).pipe(
    map(([menu, pages]) =>
      (menu.items || []).map(parent => ({
        ...parent,
        children: (parent.children || []).map(child => ({
          ...child,
          gridImage: pages.find(p => p.slug === child.object_slug)?.acf?.grid_image?.sizes
            ?.medium_large,
        })),
      }))
    ),
    shareReplay(1)
  );
}
