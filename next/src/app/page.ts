import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, Title, Meta } from '@angular/platform-browser';
import { PagesService, WpPage, WpImage } from './pages.service';

const SITE = 'Krescent Carasso Photography';

@Component({
  selector: 'app-page',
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

  /** Rows exactly as composed: galleries in fours, collections as authored. */
  rows = computed<WpImage[][]>(() => {
    const p = this.page();
    if (!p) return [];
    const acf = p.acf || {};
    if (acf.gallery?.length) {
      const out: WpImage[][] = [];
      for (let i = 0; i < acf.gallery.length; i += 4) out.push(acf.gallery.slice(i, i + 4));
      return out;
    }
    return (acf.collection || [])
      .map((l: any) => (l.image ? [l.image] : l.image_one ? [l.image_one, l.image_two] : []))
      .filter((r: WpImage[]) => r.length);
  });

  content = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.page()?.content.rendered ?? '')
  );

  constructor() {
    const slug =
      this.route.snapshot.paramMap.get('slug') ?? this.route.snapshot.data['slug'];
    this.pages.getPage(slug).subscribe(page => {
      this.page.set(page);
      if (!page) return;
      const name = page.title.rendered;
      this.title.setTitle(`${name} | ${SITE}`);
      this.meta.updateTag({ name: 'description', content: this.summarise(page.content.rendered) });
    });
  }

  ratio(image: WpImage) { return image.width / image.height; }

  alt(image: WpImage) {
    return image.alt?.trim() || `${this.page()?.title.rendered} — food photography by Krescent Carasso`;
  }

  private summarise(html: string) {
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return text.length <= 160 ? text : text.slice(0, 160).replace(/\s\S*$/, '') + '…';
  }
}
