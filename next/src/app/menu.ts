import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, Router, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { MenuService } from './menu.service';

@Component({
  selector: 'theme-menu',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './menu.html',
  styleUrl: './menu.css',
})
export class MenuComponent {
  private router = inject(Router);
  items = toSignal(inject(MenuService).items$, { initialValue: [] });

  /** First url segment, which is what opened the image grid on the old site. */
  private segment = signal(this.firstSegment(this.router.url));

  activeParent = computed(() => this.segment());
  gridOpen = computed(() =>
    this.items().some(p => p.object_slug === this.segment() && !!p.children?.length)
  );

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e =>
      this.segment.set(this.firstSegment((e as NavigationEnd).urlAfterRedirects))
    );
  }

  private firstSegment(url: string) { return url.split('/').filter(Boolean)[0] ?? ''; }

  path(parentSlug: string, childSlug?: string) {
    return '/' + parentSlug + (childSlug ? '/' + childSlug : '');
  }
}
