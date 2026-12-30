import { Directive, ElementRef, inject } from '@angular/core';

@Directive({
  selector: '[appKeyboardLink]',
  standalone: true,
  host: {
    role: 'link',
    tabindex: '0',
    class: 'keyboard-link',
    '(keydown.enter)': 'follow($event)',
  },
})
export class KeyboardLink {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  follow(event: Event): void {
    event.preventDefault();
    this.host.nativeElement.click();
  }
}
