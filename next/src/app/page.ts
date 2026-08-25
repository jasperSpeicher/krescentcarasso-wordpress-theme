import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, Title, Meta } from '@angular/platform-browser';
import { PagesService, WpPage, WpImage } from './pages.service';
import { ContactFormComponent } from './contact-form';
import { LightboxComponent } from './lightbox';

const SITE = 'Krescent Carasso Photography';
const MAX_ROW_HEIGHT = 520;
const MAX_PER_ROW = 4;

@Component({
  selector: 'app-page',
  imports: [ContactFormComponent, LightboxComponent],
  templateUrl: './page.html',
  styleUrl: './page.css',
})
export class PageComponent {
  private pages = inject(PagesService);
  private route = inject(ActivatedRoute);
  private sanitizer = inject(DomSanitizer);
  private title = inject(Title);
  private meta = inject(Meta);

  page = signal<WpPage | undefined>(undefined);
  lightboxIndex = signal<number | null>(null);

  gallery = computed<WpImage[]>(() => this.page()?.acf?.gallery ?? []);

  /** Rows exactly as composed: galleries in fours, collections as authored. */
  rows = computed<WpImage[][]>(() => {
    const p = this.page();
    if (!p) return [];
    const gallery = this.gallery();
    if (gallery.length) return chunk(gallery, MAX_PER_ROW);
    return (p.acf?.collection || [])
      .map((l: any) => (l.image ? [l.image] : l.image_one ? [l.image_one, l.image_two] : []))
      .filter((r: WpImage[]) => r.length);
  });

  /** The old layout capped a short final row at 520px instead of stretching it. */
  lastRowPartial = computed(() => {
    const r = this.rows();
    return r.length > 1 && r[r.length - 1].length < r[0].length;
  });

  /**
   * Some pages sat at two across on medium screens before going to four.
   * Pairs stay together so the switch never splits a row three-and-one.
   */
  usesPairs = computed(() => {
    const g = this.gallery();
    return g.length > 0 && chooseN(g, 1024) === 2 && chooseN(g, 1440) === MAX_PER_ROW;
  });

  /** Gallery pages show only the grid; project pages show hero, text, collection. */
  isGallery = computed(() => this.gallery().length > 0);

  hasContactForm = computed(() => (this.page()?.content.rendered ?? '').includes('wpcf7'));

  content = computed(() => {
    // The Contact Form 7 markup is replaced by our own form, so drop it and
    // everything after it; on these pages the form is the last thing in the body.
    const raw = (this.page()?.content.rendered ?? '').replace(/<div[^>]*class="wpcf7"[\s\S]*/i, '');
    return this.sanitizer.bypassSecurityTrustHtml(raw);
  });

  constructor() {
    const slug = this.route.snapshot.paramMap.get('slug') ?? this.route.snapshot.data['slug'];
    this.title.setTitle(SITE);
    this.pages.getPage(slug).subscribe(page => {
      this.page.set(page);
      if (!page) return;
      this.title.setTitle(`${page.title.rendered} | ${SITE}`);
      const description = summarise(page.content.rendered);
      if (description) this.meta.updateTag({ name: 'description', content: description });
    });
  }

  pairs(row: WpImage[]) { return chunk(row, 2); }

  /** Flat order across rows, so next/previous walks the page as displayed. */
  allImages = computed<WpImage[]>(() => this.rows().flat());

  openLightbox(image: WpImage) {
    this.lightboxIndex.set(this.allImages().findIndex(i => i.id === image.id));
  }

  /** Widths proportional to aspect ratio give every image in a row equal height. */
  flexFor(image: WpImage) {
    const ratio = image.width / image.height;
    return this.lastRowPartial()
      ? `0 1 ${(ratio * MAX_ROW_HEIGHT).toFixed(2)}px`
      : `${ratio.toFixed(4)} 1 0`;
  }

  alt(image: WpImage) {
    return image.alt?.trim() || `${this.page()?.title.rendered} — food photography by Krescent Carasso`;
  }
}

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** The old computeRowImageCount(): smallest N whose tallest row fits 520px. */
function chooseN(images: WpImage[], width: number): number {
  const padding = width > 768 ? 6 : 0;
  for (let n = 1; n <= MAX_PER_ROW; n++) {
    const rows = chunk(images, n);
    const first = rows[0].length;
    const tallest = Math.max(...rows.map(r => {
      const ratios = r.reduce((sum, i) => sum + i.width / i.height, 0);
      const computed = (width - (r.length - 1) * padding) / ratios;
      return padding + (r.length === first ? computed : Math.min(computed, MAX_ROW_HEIGHT));
    }));
    if (tallest <= MAX_ROW_HEIGHT) return n;
  }
  return MAX_PER_ROW;
}

function summarise(html: string) {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length <= 160 ? text : text.slice(0, 160).replace(/\s\S*$/, '') + '…';
}
