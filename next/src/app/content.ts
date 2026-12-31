// The site's content, built from content/ by scripts/build-content.mjs.
import site from '../generated/site.json';

export interface Img {
  url: string;     // full size, for the lightbox
  large: string;   // display size
  medium: string;  // menu thumbnails
  width: number;
  height: number;
  alt: string;
}

export interface Page {
  slug: string;
  kind: 'home' | 'page' | 'project';
  path: string;
  title: string;
  body: string;
  hero?: Img;
  grid_image?: Img;
  contact_form: boolean;
  pairs: boolean;
  gallery?: Img[][];
  collection?: Img[][];
}

export interface MenuItem {
  title: string;
  path: string;
  slug: string;
  columns?: number; // how many projects sit side by side; 4 if not set
  children?: { title: string; path: string; gridImage?: string }[];
}

export const SITE = site as unknown as { pages: Record<string, Page>; menu: MenuItem[] };

export const PROJECT_SLUGS = Object.values(SITE.pages).filter(p => p.kind === 'project').map(p => p.slug);
export const PAGE_SLUGS = Object.values(SITE.pages).filter(p => p.kind === 'page').map(p => p.slug);
