import { Component, HostListener, computed, input, linkedSignal, output } from '@angular/core';
import { WpImage } from './pages.service';

@Component({
  selector: 'theme-lightbox',
  templateUrl: './lightbox.html',
  styleUrl: './lightbox.css',
})
export class LightboxComponent {
  images = input.required<WpImage[]>();
  start = input(0);
  closed = output<void>();

  index = linkedSignal(() => this.start());
  current = computed(() => this.images()[this.index()]);

  next(event?: Event) {
    event?.stopPropagation();
    this.index.update(i => (i + 1) % this.images().length);
  }

  previous(event?: Event) {
    event?.stopPropagation();
    this.index.update(i => (i - 1 + this.images().length) % this.images().length);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') this.closed.emit();
    if (event.key === 'ArrowRight') this.next();
    if (event.key === 'ArrowLeft') this.previous();
  }
}
