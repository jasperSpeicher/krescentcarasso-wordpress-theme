import { Component, computed, effect, input, signal } from '@angular/core';
import { Img } from './content';

const MAX_SIZE = 1024;
const MIN_PADDING = 80;

/** As on the old site: the clicked photo grows from its place on the page while the backdrop fades in. */
@Component({
  selector: 'theme-lightbox',
  templateUrl: './lightbox.html',
  styleUrl: './lightbox.css',
  host: {
    '(document:keydown)': 'onKey($event)',
    '(window:popstate)': 'visible.set(false)',
    '(window:resize)': 'visible() && rect.set(fit())',
  },
})
export class LightboxComponent {
  images = input.required<Img[]>();

  visible = signal(false);
  /** Only opening is animated; previous and next swap in place. */
  growing = signal(false);
  rect = signal({ top: 0, left: 0, width: 0, height: 0 });
  /** Shown until the full-size photo has loaded. */
  placeholder = signal('');
  private index = signal(0);
  current = computed(() => this.images()[this.index()]);

  constructor() {
    effect(() => { this.images(); this.visible.set(false); });
  }

  open(image: Img, event: Event) {
    const clicked = event.target as HTMLImageElement;
    const { top, left, width } = clicked.getBoundingClientRect();
    this.index.set(this.images().findIndex(i => i.url === image.url));
    this.placeholder.set(clicked.src);
    this.growing.set(true);
    this.rect.set({ top, left, width, height: width * image.height / image.width });
    this.visible.set(true);
    // A history entry of its own, so the browser's Back button closes the photo.
    history.pushState({ ...history.state, lightbox: true }, '');
    setTimeout(() => this.visible() && this.rect.set(this.fit()), 100);
  }

  close(event?: Event) {
    event?.preventDefault();
    if (!this.visible()) return;
    this.visible.set(false);
    history.back();
  }

  step(by: number, event?: Event) {
    event?.stopPropagation();
    const count = this.images().length;
    this.index.update(i => (i + by + count) % count);
    this.placeholder.set(this.current().large);
    this.growing.set(false);
    this.rect.set(this.fit());
  }

  fit() {
    const image = this.current();
    const scale = Math.min(
      Math.min(MAX_SIZE, window.innerWidth - MIN_PADDING) / image.width,
      Math.min(MAX_SIZE, window.innerHeight - MIN_PADDING) / image.height,
    );
    const width = image.width * scale, height = image.height * scale;
    return { width, height, top: (window.innerHeight - height) / 2, left: (window.innerWidth - width) / 2 };
  }

  onKey(event: KeyboardEvent) {
    if (!this.visible()) return;
    if (event.key === 'Escape') this.close();
    if (event.key === 'ArrowRight') this.step(1);
    if (event.key === 'ArrowLeft') this.step(-1);
  }
}
