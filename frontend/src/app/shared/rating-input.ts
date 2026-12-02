import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** 1–5 confidence picker. Clicking the current value clears it (emits null). */
@Component({
  selector: 'app-rating-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="inline-flex items-center gap-1"
      role="radiogroup"
      [attr.aria-label]="'Confidence in ' + label()"
    >
      @for (n of levels; track n) {
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="value() === n"
          [attr.aria-label]="n + ' of 5'"
          [title]="titles[n - 1]"
          (click)="changed.emit(value() === n ? null : n)"
          class="h-3.5 w-6 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          [class]="
            (value() ?? 0) >= n
              ? 'bg-brand-600 hover:bg-brand-700'
              : 'bg-slate-200 hover:bg-slate-300'
          "
        ></button>
      }
    </div>
  `,
})
export class RatingInput {
  readonly value = input<number | null>(null);
  readonly label = input('skill');
  readonly changed = output<number | null>();

  protected readonly levels = [1, 2, 3, 4, 5];
  protected readonly titles = ['Beginner', 'Basic', 'Comfortable', 'Strong', 'Expert'];
}
