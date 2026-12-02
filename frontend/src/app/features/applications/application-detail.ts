import { CurrencyPipe, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApplicationsApi } from '../../core/api/applications.api';
import { errorMessage } from '../../core/api/error-message';
import { SkillsApi } from '../../core/api/skills.api';
import { ApplicationStatus, ApplicationDetail as Detail, Round } from '../../core/models';
import { RatingInput } from '../../shared/rating-input';
import { InterviewTimeline } from './interview-timeline';
import { PrepChecklist } from './prep-checklist';
import { suggestedStage } from '../../shared/rounds';
import { GAP_META, STATUS_META } from '../../shared/status';

@Component({
  selector: 'app-application-detail',
  imports: [RouterLink, DatePipe, CurrencyPipe, RatingInput, InterviewTimeline, PrepChecklist],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/board" class="text-sm text-slate-500 hover:text-slate-800">← Board</a>

    @if (error()) {
      <p class="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
        {{ error() }}
      </p>
    }

    @if (app(); as a) {
      <div class="mt-2 mb-6 flex flex-wrap items-start gap-3">
        <div>
          <h1 class="text-2xl font-semibold">{{ a.company }}</h1>
          <p class="text-slate-600">{{ a.roleTitle }}</p>
        </div>
        <span class="chip mt-1.5" [class]="statusMeta[a.status].badge">{{
          statusMeta[a.status].label
        }}</span>
        <div class="ml-auto flex gap-2">
          <a [routerLink]="['/applications', a.id, 'edit']" class="btn-secondary">Edit</a>
          <button type="button" class="btn-danger" (click)="remove()" [disabled]="deleting()">
            {{ confirmDelete() ? 'Click again to delete' : 'Delete' }}
          </button>
        </div>
      </div>

      <div class="grid gap-6 lg:grid-cols-3">
        <div class="space-y-6 lg:col-span-2">
          <!-- Skill gap: the core feature -->
          <section class="card p-5">
            <div class="mb-4 flex items-baseline gap-3">
              <h2 class="font-semibold">Skill match</h2>
              @if (a.skillGap.matchPct !== null) {
                <span class="text-sm text-slate-500">
                  <strong class="text-slate-900">{{ a.skillGap.matchPct }}%</strong> of required
                  skills rated strong
                </span>
              }
            </div>

            @if (a.skillGap.skills.length === 0) {
              <p class="text-sm text-slate-500">
                No skills detected yet.
                <a
                  [routerLink]="['/applications', a.id, 'edit']"
                  class="text-brand-600 hover:underline dark:text-brand-400"
                  >Paste the job description</a
                >
                to see how you match.
              </p>
            } @else {
              @if (unrated() > 0) {
                <p class="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  Rate your confidence below to get an accurate match ({{ unrated() }} unrated).
                </p>
              }
              <ul class="divide-y divide-slate-100">
                @for (s of a.skillGap.skills; track s.id) {
                  <li class="flex flex-wrap items-center gap-3 py-2.5">
                    <span class="min-w-32 flex-1 text-sm font-medium">
                      {{ s.name }}
                      @if (s.mentions > 1) {
                        <span class="text-xs font-normal text-slate-400"
                          >mentioned {{ s.mentions }}×</span
                        >
                      }
                    </span>
                    <app-rating-input
                      [value]="s.rating"
                      [label]="s.name"
                      (changed)="rate(s.id, $event)"
                    />
                    <span class="chip w-20 justify-center" [class]="gapMeta[s.status].badge">{{
                      gapMeta[s.status].label
                    }}</span>
                  </li>
                }
              </ul>
              @if (gapCount() > 0) {
                <button
                  type="button"
                  class="btn-secondary mt-4 w-full sm:w-auto"
                  (click)="checklist()?.addFromGaps()"
                >
                  Add my {{ gapCount() }} gap{{ gapCount() === 1 ? '' : 's' }} to the checklist
                </button>
              }
            }
          </section>

          @if (suggestion(); as next) {
            <div
              class="flex flex-wrap items-center gap-3 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm"
              role="status"
            >
              <span class="flex-1 text-brand-700">
                A round is on the calendar — move this application to
                <strong>{{ statusMeta[next].label }}</strong>?
              </span>
              <button type="button" class="btn-primary py-1.5" (click)="moveTo(next)">
                Move to {{ statusMeta[next].label }}
              </button>
              <button type="button" class="btn-ghost py-1.5" (click)="suggestion.set(null)">
                Not now
              </button>
            </div>
          }

          <app-interview-timeline [applicationId]="a.id" (roundAdded)="onRoundAdded($event)" />

          <app-prep-checklist [applicationId]="a.id" />
        </div>

        <aside class="space-y-6">
          <section class="card space-y-3 p-5 text-sm">
            <h2 class="font-semibold">Details</h2>
            <dl class="space-y-2">
              <div class="flex justify-between gap-4">
                <dt class="text-slate-500">Applied</dt>
                <dd>{{ (a.appliedAt | date: 'd MMM y') ?? '—' }}</dd>
              </div>
              <div class="flex justify-between gap-4">
                <dt class="text-slate-500">Location</dt>
                <dd class="text-right">{{ a.location ?? '—' }}</dd>
              </div>
              <div class="flex justify-between gap-4">
                <dt class="text-slate-500">Salary</dt>
                <dd>
                  @if (a.salaryMin || a.salaryMax) {
                    {{ a.salaryMin | currency: 'SGD' : 'symbol-narrow' : '1.0-0' }} –
                    {{ a.salaryMax | currency: 'SGD' : 'symbol-narrow' : '1.0-0' }}
                  } @else {
                    —
                  }
                </dd>
              </div>
              <div class="flex justify-between gap-4">
                <dt class="text-slate-500">Updated</dt>
                <dd>{{ a.updatedAt | date: 'd MMM, HH:mm' }}</dd>
              </div>
            </dl>
            @if (a.jobUrl) {
              <a [href]="a.jobUrl" target="_blank" rel="noopener" class="btn-secondary w-full"
                >Open job posting ↗</a
              >
            }
          </section>

          @if (a.notes) {
            <section class="card p-5 text-sm">
              <h2 class="mb-2 font-semibold">Notes</h2>
              <p class="whitespace-pre-line text-slate-700">{{ a.notes }}</p>
            </section>
          }
        </aside>
      </div>

      @if (a.jdText) {
        <details class="card mt-6 p-5">
          <summary class="cursor-pointer font-semibold">Job description</summary>
          <p class="mt-3 text-sm whitespace-pre-line text-slate-700">{{ a.jdText }}</p>
        </details>
      }
    } @else if (!error()) {
      <p class="py-20 text-center text-slate-400">Loading…</p>
    }
  `,
})
export class ApplicationDetail implements OnInit {
  readonly id = input.required<number, string>({ transform: Number });

  private readonly api = inject(ApplicationsApi);
  private readonly skillsApi = inject(SkillsApi);
  private readonly router = inject(Router);

  protected readonly statusMeta = STATUS_META;
  protected readonly gapMeta = GAP_META;
  protected readonly app = signal<Detail | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly confirmDelete = signal(false);
  protected readonly deleting = signal(false);
  /** Stage to offer after a round is added (2.4); null hides the banner. */
  protected readonly suggestion = signal<ApplicationStatus | null>(null);
  protected readonly checklist = viewChild(PrepChecklist);
  /** Skills this job needs that are rated below 3 or not rated yet. */
  protected readonly gapCount = computed(
    () =>
      this.app()?.skillGap.skills.filter((s) => s.status === 'gap' || s.status === 'unrated')
        .length ?? 0,
  );
  protected readonly unrated = computed(
    () => this.app()?.skillGap.skills.filter((s) => s.rating === null).length ?? 0,
  );

  ngOnInit(): void {
    this.api.get(this.id()).subscribe({
      next: (a) => this.app.set(a),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  /** Rating here updates your global skill profile, then refreshes this job's match. */
  protected rate(skillId: number, rating: number | null): void {
    this.skillsApi.rate([{ skillId, rating }]).subscribe({
      next: () =>
        this.api
          .skillGap(this.id())
          .subscribe((skillGap) => this.app.update((a) => (a ? { ...a, skillGap } : a))),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected onRoundAdded(round: Round): void {
    const current = this.app()?.status;
    this.suggestion.set(current ? suggestedStage(round.roundType, current) : null);
  }

  protected moveTo(status: ApplicationStatus): void {
    this.suggestion.set(null);
    this.api.update(this.id(), { status }).subscribe({
      next: (a) => this.app.set(a),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected remove(): void {
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      setTimeout(() => this.confirmDelete.set(false), 3000);
      return;
    }
    this.deleting.set(true);
    this.api.delete(this.id()).subscribe({
      next: () => void this.router.navigate(['/board']),
      error: (err) => {
        this.error.set(errorMessage(err));
        this.deleting.set(false);
      },
    });
  }
}
