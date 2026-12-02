import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api/error-message';
import { AuthService } from '../../core/auth/auth.service';
import { OAUTH_ERRORS, OauthButtons } from './oauth-buttons';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, OauthButtons],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-screen items-center justify-center px-4">
      <div class="w-full max-w-sm">
        <div class="mb-8 text-center">
          <span
            class="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-brand-600 font-semibold text-on-brand"
            >JT</span
          >
          <h1 class="text-2xl font-semibold">Welcome back</h1>
          <p class="mt-1 text-sm text-slate-500">
            Track applications. Spot skill gaps. Prep smarter.
          </p>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()" class="card space-y-4 p-6" novalidate>
          @if (error()) {
            <p class="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
              {{ error() }}
            </p>
          }
          <div>
            <label class="label" for="email">Email</label>
            <input
              id="email"
              type="email"
              class="input"
              formControlName="email"
              autocomplete="email"
            />
          </div>
          <div>
            <label class="label" for="password">Password</label>
            <input
              id="password"
              type="password"
              class="input"
              formControlName="password"
              autocomplete="current-password"
            />
          </div>
          <button type="submit" class="btn-primary w-full" [disabled]="loading()">
            {{ loading() ? 'Signing in…' : 'Sign in' }}
          </button>
          <button
            type="button"
            class="btn-secondary w-full"
            (click)="useDemo()"
            [disabled]="loading()"
          >
            Try the demo account
          </button>
          <app-oauth-buttons />
        </form>

        <p class="mt-6 text-center text-sm text-slate-500">
          New here?
          <a
            routerLink="/register"
            class="font-medium text-brand-600 hover:underline dark:text-brand-400"
            >Create an account</a
          >
        </p>
      </div>
    </div>
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(
    OAUTH_ERRORS[this.route.snapshot.queryParamMap.get('oauthError') ?? ''] ?? null,
  );
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected useDemo(): void {
    this.form.setValue({ email: 'demo@jobtrail.dev', password: 'demo1234' });
    this.submit();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.error.set('Please enter your email and password.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: () =>
        void this.router.navigateByUrl(
          this.route.snapshot.queryParamMap.get('returnUrl') ?? '/dashboard',
        ),
      error: (err) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }
}
