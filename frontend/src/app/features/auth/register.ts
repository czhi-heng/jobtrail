import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api/error-message';
import { AuthService } from '../../core/auth/auth.service';
import { OauthButtons } from './oauth-buttons';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, OauthButtons],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-screen items-center justify-center px-4">
      <div class="w-full max-w-sm">
        <h1 class="mb-6 text-center text-2xl font-semibold">Create your JobTrail account</h1>

        <form [formGroup]="form" (ngSubmit)="submit()" class="card space-y-4 p-6" novalidate>
          @if (error()) {
            <p class="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
              {{ error() }}
            </p>
          }
          <div>
            <label class="label" for="name">Name</label>
            <input id="name" class="input" formControlName="name" autocomplete="name" />
          </div>
          <div>
            <label class="label" for="email">Email</label>
            <input
              id="email"
              type="email"
              class="input"
              formControlName="email"
              autocomplete="email"
            />
            @if (form.controls.email.touched && form.controls.email.invalid) {
              <p class="field-error">Enter a valid email address.</p>
            }
          </div>
          <div>
            <label class="label" for="password">Password</label>
            <input
              id="password"
              type="password"
              class="input"
              formControlName="password"
              autocomplete="new-password"
            />
            @if (form.controls.password.touched && form.controls.password.invalid) {
              <p class="field-error">At least 8 characters.</p>
            }
          </div>
          <button type="submit" class="btn-primary w-full" [disabled]="loading()">
            {{ loading() ? 'Creating account…' : 'Create account' }}
          </button>
          <app-oauth-buttons />
        </form>

        <p class="mt-6 text-center text-sm text-slate-500">
          Already have an account?
          <a
            routerLink="/login"
            class="font-medium text-brand-600 hover:underline dark:text-brand-400"
            >Sign in</a
          >
        </p>
      </div>
    </div>
  `,
})
export class Register {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
  });

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    const { name, email, password } = this.form.getRawValue();
    this.auth.register(name, email, password).subscribe({
      next: () => void this.router.navigate(['/skills'], { queryParams: { welcome: 1 } }),
      error: (err) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }
}
