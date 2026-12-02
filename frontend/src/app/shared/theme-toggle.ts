import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ThemeService } from '../core/theme';

@Component({
  selector: 'app-theme-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="btn-ghost"
      [attr.aria-label]="label()"
      [attr.title]="label()"
      [attr.aria-pressed]="dark()"
      (click)="theme.toggle()"
    >
      <span aria-hidden="true">{{ dark() ? '☀' : '☾' }}</span>
    </button>
  `,
})
export class ThemeToggle {
  protected readonly theme = inject(ThemeService);
  protected readonly dark = computed(() => this.theme.theme() === 'dark');
  protected readonly label = computed(() =>
    this.dark() ? 'Switch to light mode' : 'Switch to dark mode',
  );
}
