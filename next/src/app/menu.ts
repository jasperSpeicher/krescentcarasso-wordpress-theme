import { Component, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MenuService } from './menu.service';

@Component({
  selector: 'theme-menu',
  imports: [AsyncPipe, RouterLink, RouterLinkActive],
  templateUrl: './menu.html',
  styleUrl: './menu.css',
})
export class MenuComponent {
  items$ = inject(MenuService).items$;

  /** Same mapping as the old menu: parent/child, e.g. projects/arca. */
  path(parentSlug: string, childSlug?: string) {
    return '/' + parentSlug + (childSlug ? '/' + childSlug : '');
  }
}
