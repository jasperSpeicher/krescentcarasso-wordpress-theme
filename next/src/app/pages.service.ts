import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, shareReplay } from 'rxjs';

const SOURCE = 'https://www.krescentcarasso.com/wp-json/wp/v2/pages';

export interface WpImage {
  id: number; url: string; width: number; height: number; alt: string;
  sizes: { large: string; medium_large: string; thumbnail: string };
}
export interface WpPage {
  slug: string;
  title: { rendered: string };
  content: { rendered: string };
  acf: any;
}

@Injectable({ providedIn: 'root' })
export class PagesService {
  private http = inject(HttpClient);
  private pages$ = this.http.get<WpPage[]>(SOURCE).pipe(shareReplay(1));

  all(): Observable<WpPage[]> {
    return this.pages$;
  }

  getPage(slug: string): Observable<WpPage | undefined> {
    return this.pages$.pipe(map(pages => pages.find(p => p.slug === slug)));
  }
}
