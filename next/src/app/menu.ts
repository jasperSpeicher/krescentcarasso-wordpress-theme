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

  /** The image grid opens at the parent's own address only, never on its children's pages. */
  private path = signal(this.pathOf(this.router.url));
  activeParent = computed(() => this.items.find(p => p.path === this.path() && p.children?.length)?.slug);
  gridOpen = computed(() => !!this.activeParent());

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e =>
      this.path.set(this.pathOf((e as NavigationEnd).urlAfterRedirects))
    );
  }

  private pathOf(url: string) { return url.replace(/[?#].*$/, '').replace(/(.)\/$/, '$1'); }
}
