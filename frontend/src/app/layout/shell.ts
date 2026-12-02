import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ThemeToggle } from '../shared/theme-toggle';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ThemeToggle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <nav class="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
        <a routerLink="/dashboard" class="flex items-center gap-2 font-semibold text-slate-900">
          <span
            class="grid h-7 w-7 place-items-center rounded-lg bg-brand-600 text-sm text-on-brand"
            >JT</span
          >
          JobTrail
        </a>

        <div class="hidden items-center gap-1 sm:flex">
          @for (link of links; track link.path) {
            <a
              [routerLink]="link.path"
              routerLinkActive="bg-slate-100 text-slate-900"
              class="nav-link"
              >{{ link.label }}</a
            >
          }
        </div>

        <div class="ml-auto hidden items-center gap-3 sm:flex">
          <app-theme-toggle />
          <span class="text-sm text-slate-500">{{ auth.user()?.name }}</span>
          <button type="button" class="btn-ghost" (click)="auth.logout()">Log out</button>
        </div>

        <app-theme-toggle class="ml-auto sm:hidden" />
        <button
          type="button"
          class="btn-ghost sm:hidden"
          [attr.aria-expanded]="menuOpen()"
          aria-label="Toggle menu"
          (click)="menuOpen.set(!menuOpen())"
        >
          ☰
        </button>
      </nav>

      @if (menuOpen()) {
        <div class="border-t border-slate-200 px-4 py-2 sm:hidden">
          @for (link of links; track link.path) {
            <a
              [routerLink]="link.path"
              (click)="menuOpen.set(false)"
              class="block rounded-md px-2 py-2 text-slate-700"
            >
              {{ link.label }}
            </a>
          }
          <button
            type="button"
            class="block w-full rounded-md px-2 py-2 text-left text-slate-700"
            (click)="auth.logout()"
          >
            Log out
          </button>
        </div>
      }
    </header>

    <main class="mx-auto max-w-7xl px-4 py-6">
      <router-outlet />
    </main>
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly menuOpen = signal(false);
  protected readonly links = [
    { path: '/dashboard', label: 'Dashboard' },
    { path: '/board', label: 'Board' },
    { path: '/skills', label: 'Skill Radar' },
  ];
}
