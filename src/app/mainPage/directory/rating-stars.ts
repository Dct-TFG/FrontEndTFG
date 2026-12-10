import { Component, computed, inject, input } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-rating-stars',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    @if (count() > 0 && average() !== null) {
      <span class="rs">
        <span class="rs-track" aria-hidden="true">
          ★★★★★<span class="rs-fill" [style.width.%]="percent()">★★★★★</span>
        </span>
        <span class="rs-value">{{ formatted() }}</span>
        @if (showCount()) {
          @if (!compact()) {
            <span class="rs-count">({{ (count() === 1 ? 'dashboard.directory.reviewsCountOne' : 'dashboard.directory.reviewsCount') | translate: { count: count() } }})</span>
          } @else {
            <span class="rs-count">({{ count() }})</span>
          }
        }
      </span>
    } @else {
      <span class="rs rs-empty">{{ 'dashboard.directory.noReviews' | translate }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .rs {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 14px;
      color: var(--text);
    }
    .rs-track {
      position: relative;
      display: inline-block;
      color: #d9dfd6;
      letter-spacing: 1px;
      line-height: 1;
    }
    .rs-fill {
      position: absolute;
      inset: 0 auto 0 0;
      overflow: hidden;
      white-space: nowrap;
      color: #e0a100;
    }
    .rs-value {
      font-weight: 700;
      color: var(--green-dark);
    }
    .rs-count {
      color: var(--muted);
      font-size: 13px;
    }
    .rs-empty {
      color: var(--muted);
      font-size: 13px;
    }
  `
})
export class RatingStars {
  private readonly translate = inject(TranslateService);

  readonly average = input<number | null>(null);
  readonly count = input(0);
  readonly compact = input(false);
  readonly showCount = input(true);

  readonly percent = computed(() => ((this.average() ?? 0) / 5) * 100);
  readonly formatted = computed(() =>
    new Intl.NumberFormat(this.translate.getCurrentLang() || 'es', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }).format(this.average() ?? 0)
  );
}
