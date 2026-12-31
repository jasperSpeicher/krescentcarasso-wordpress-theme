import { Injectable, inject, DOCUMENT } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { Page } from './content';

const ORIGIN = 'https://krescentcarasso.com';
const SITE_NAME = 'Krescent Carasso Photography';
const HOME_TITLE = `${SITE_NAME} | San Francisco Food Photographer`;
const DEFAULT_DESCRIPTION =
  'Bay Area food and portrait photographer Krescent Carasso. Commercial and ' +
  'editorial work for restaurants, wineries and publications including ' +
  'The New York Times, Forbes and GQ.';
const DEFAULT_IMAGE = 'https://images.krescentcarasso.com/uploads/2016/12/arca-52-1024x683.jpg';

/**
 * Sets the document head for a page. Runs during prerendering, so every tag
 * here is in the HTML a crawler receives, not added afterwards by JavaScript.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private title = inject(Title);
  private meta = inject(Meta);
  private doc = inject(DOCUMENT);

  /** A route with no page behind it: keep it out of the index. */
  setNotFound() {
    this.meta.updateTag({ name: 'robots', content: 'noindex, follow' });
    this.title.setTitle(HOME_TITLE);
    this.meta.updateTag({ name: 'description', content: DEFAULT_DESCRIPTION });
    this.setCanonical(`${ORIGIN}/`);
  }

  setForPage(page: Page) {
    this.meta.removeTag("name='robots'");
    const isHome = page.kind === 'home';
    const title = isHome ? HOME_TITLE : `${page.title} | ${SITE_NAME}`;
    const description = summarise(page.body) || DEFAULT_DESCRIPTION;
    const url = ORIGIN + page.path;
    const image = page.hero?.large ?? page.grid_image?.large ?? DEFAULT_IMAGE;

    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: isHome ? SITE_NAME : page.title });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:image', content: image });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.setCanonical(url);
  }

  private setCanonical(href: string) {
    let link = this.doc.head.querySelector("link[rel='canonical']") as HTMLLinkElement | null;
    if (!link) {
      link = this.doc.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.doc.head.appendChild(link);
    }
    link.setAttribute('href', href);
  }
}

function summarise(html: string) {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length <= 160 ? text : text.slice(0, 160).replace(/\s\S*$/, '') + '…';
}
