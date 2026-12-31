import { Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer } from '@angular/platform-browser';
import { toSignal } from '@angular/core/rxjs-interop';
import { SITE, Img } from './content';
import { SeoService } from './seo.service';
import { ContactFormComponent } from './contact-form';
import { LightboxComponent } from './lightbox';

const MAX_ROW_HEIGHT = 520;

@Component({
  selector: 'app-page',
  imports: [ContactFormComponent, LightboxComponent],
  templateUrl: './page.html',
  styleUrl: './page.css',
})
export class PageComponent {
  private route = inject(ActivatedRoute);
  private sanitizer = inject(DomSanitizer);
  private seo = inject(SeoService);

  // Follow the route rather than reading it once: Angular reuses this component
  // when moving between two projects, so a one-time read would go stale.
  private params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  private slug = computed(() => this.params().get('slug') ?? this.route.snapshot.data['slug']);

  page = computed(() => SITE.pages[this.slug()]);
  isGallery = computed(() => !!this.page()?.gallery?.length);
  /** Rows exactly as composed: the gallery's fours, or the collection as authored. */
  rows = computed<Img[][]>(() => this.page()?.gallery ?? this.page()?.collection ?? []);
  allImages = computed(() => this.rows().flat());
  body = computed(() => this.sanitizer.bypassSecurityTrustHtml(this.page()?.body ?? ''));

  /** The old layout capped a short final row at 520px instead of stretching it. */
  lastRowPartial = computed(() => {
    const r = this.rows();
    return r.length > 1 && r[r.length - 1].length < r[0].length;
  });

  /** The hero stays transparent until its photo has loaded, then fades in. */
  heroLoaded = signal(false);

  constructor() {
    // The first page fades in from the stylesheet, before any script has run.
    let firstLoad = !inject(Router).navigated;
    effect(() => {
      const page = this.page();
      this.heroLoaded.set(false);
      if (!firstLoad) this.scrollToTop();
      firstLoad = false;
      if (page?.hero && typeof Image !== 'undefined') {
        const preload = new Image();
        preload.onload = () => { if (this.page() === page) this.heroLoaded.set(true); };
        preload.src = page.hero.url;
      }
      if (page) this.seo.setForPage(page);
      else this.seo.setNotFound();
    });
  }

  /** Jumps to the top with the page dimmed; the stylesheet then fades it back up. */
  scrollToTop() {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    html.classList.add('scrolling');
    html.scrollTop = 0;
    getComputedStyle(html).opacity; // apply the dimmed state before removing it
    html.classList.remove('scrolling');
  }

  pairs(row: Img[]) {
    const out: Img[][] = [];
    for (let i = 0; i < row.length; i += 2) out.push(row.slice(i, i + 2));
    return out;
  }

  /** Widths proportional to aspect ratio give every image in a row equal height. */
  flexFor(image: Img) {
    const ratio = image.width / image.height;
    return this.lastRowPartial()
      ? `0 1 ${(ratio * MAX_ROW_HEIGHT).toFixed(2)}px`
      : `${ratio.toFixed(4)} 1 0`;
  }

  /**
   * Only authored alt text is trusted. Every title in the old media library was
   * a filename, so the fallback describes the work rather than the file.
   */
  alt(image: Img) {
    return image.alt.trim() || `${this.page()?.title} — food photography by Krescent Carasso`;
  }
}
