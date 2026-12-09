import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from './seo.service';

/** Prerendered to 404.html, which the static host serves with a real 404 status. */
@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `<div class="theme-page-body container-fluid"><div class="theme-body-text">
    <div class="content"><p>That page doesn't exist. <a routerLink="/">Back to the work.</a></p></div>
  </div></div>`,
})
export class NotFoundComponent {
  constructor() { inject(SeoService).setNotFound(); }
}
