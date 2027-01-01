import {
  Component,
  HostListener,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  inject,
  input,
  output,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

export type LegalSection = 'privacy' | 'terms' | 'cookies';

const SECTIONS: { id: LegalSection; items: number[] }[] = [
  { id: 'privacy', items: [1, 2, 3, 4, 5, 6, 7] },
  { id: 'terms', items: [1, 2, 3, 4, 5] },
  { id: 'cookies', items: [1, 2, 3] },
];

@Component({
  selector: 'app-legal-dialog',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './legal-dialog.html',
  styleUrl: './legal-dialog.css',
})
export class LegalDialog implements OnInit, OnDestroy {
  private readonly injector = inject(Injector);
  private readonly opener = document.activeElement as HTMLElement | null;

  readonly section = input<LegalSection>('privacy');
  readonly closed = output<void>();

  readonly sections = SECTIONS;

  ngOnInit(): void {
    afterNextRender(
      () => {
        const heading = document.getElementById(`legal-${this.section()}`);
        heading?.focus();
        heading?.scrollIntoView({ block: 'start' });
      },
      { injector: this.injector },
    );
  }

  ngOnDestroy(): void {
    this.opener?.focus();
  }

  @HostListener('document:keydown.escape')
  close(): void {
    this.closed.emit();
  }
}
