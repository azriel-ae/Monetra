import { Injectable, signal } from '@angular/core';

/** Tiny toast + confirmation notifications shared across pages. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly message = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined;

  show(text: string, ms = 2800): void {
    this.message.set(text);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.message.set(''), ms);
  }
}
