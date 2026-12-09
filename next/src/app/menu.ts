import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { SITE } from './content';

@Component({
  selector: 'theme-menu',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './menu.html',
  styleUrl: './menu.css',
})
export class MenuComponent {
  private router = inject(Router);
  items = SITE.menu;

  /** First url segment, which is what opened the image grid on the old site. */
  private segment = signal(this.firstSegment(this.router.url));
  activeParent = computed(() => this.segment());
  gridOpen = computed(() => this.items.some(p => p.slug === this.segment() && !!p.children?.length));

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e =>
      this.segment.set(this.firstSegment((e as NavigationEnd).urlAfterRedirects))
    );
  }

  private firstSegment(url: string) { return url.split('/').filter(Boolean)[0] ?? ''; }
}
