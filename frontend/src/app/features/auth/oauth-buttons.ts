import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { map } from 'rxjs';

/**
 * "Continue with GitHub". A plain link, not an XHR: sign-in is a full-page redirect to GitHub and back
 * (see docs/architecture.md). Only shown when the API says GitHub is configured.
 */
@Component({
  selector: 'app-oauth-buttons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (github()) {
      <div class="my-1 flex items-center gap-3 text-xs text-slate-400" aria-hidden="true">
        <span class="h-px flex-1 bg-slate-200"></span>or<span
          class="h-px flex-1 bg-slate-200"
        ></span>
      </div>
      <a href="/api/v1/auth/github" class="btn-secondary w-full">
        <svg viewBox="0 0 16 16" class="h-4 w-4" fill="currentColor" aria-hidden="true">
          <path
            d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
          />
        </svg>
        Continue with GitHub
      </a>
    }
  `,
})
export class OauthButtons implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly github = signal(false);

  ngOnInit(): void {
    this.http
      .get<{ data: { github: boolean } }>('/api/v1/auth/providers')
      .pipe(map((r) => r.data.github))
      .subscribe({
        next: (enabled) => this.github.set(enabled),
        error: () => this.github.set(false),
      });
  }
}

/** Messages for the `?oauthError=` the API's GitHub callback redirects with. */
export const OAUTH_ERRORS: Record<string, string> = {
  github_denied: 'GitHub sign-in was cancelled.',
  github_state: 'That sign-in link expired or was already used. Please try again.',
  github_no_email: 'Your GitHub account has no verified email address, which JobTrail needs.',
  github_conflict:
    'An account with this email is already linked to a different GitHub account. Sign in with your password instead.',
  github_failed: 'GitHub sign-in failed. Please try again.',
};
