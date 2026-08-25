import { Component, inject, signal } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { MenuComponent } from './menu';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, MenuComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private router = inject(Router);

  /** The old shell put the url segments on .app so pages could style themselves. */
  pageClasses = signal('home');

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => {
      const segments = (e as NavigationEnd).urlAfterRedirects.split('/').filter(Boolean);
      this.pageClasses.set(segments.length ? segments.join(' ') : 'home');
    });
  }
}
