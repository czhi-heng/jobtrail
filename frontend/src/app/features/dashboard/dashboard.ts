import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { errorMessage } from '../../core/api/error-message';
import { InsightsApi } from '../../core/api/insights.api';
import { FunnelStage, Pipeline, UpcomingRound } from '../../core/models';
import { ROUND_TYPE_LABELS } from '../../shared/rounds';
import { STATUS_META } from '../../shared/status';
import { WeeklyChart } from './weekly-chart';

const STAGE_LABELS: Record<FunnelStage, string> = {
  applied: 'Applied',
  assessment: 'Assessment',
  interview: 'Interview',
  offer: 'Offer',
};

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe, WeeklyChart],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-6 flex flex-wrap items-center gap-3">
      <h1 class="text-xl font-semibold">Dashboard</h1>
      <a routerLink="/applications/new" class="btn-primary ml-auto">+ Add application</a>
    </div>

    @if (error()) {
      <p class="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
        {{ error() }}
      </p>
    }

    @if (pipeline(); as p) {
      @if (p.total === 0) {
        <section class="card p-8 text-center">
          <h2 class="text-lg font-semibold">Nothing to show yet</h2>
          <p class="mt-1 text-slate-500">
            Add your first application and this page fills up with your pipeline.
          </p>
          <a routerLink="/applications/new" class="btn-primary mt-4">Add an application</a>
        </section>
      } @else {
        <!-- KPI row -->
        <section class="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Key numbers">
          @for (k of kpis(); track k.label) {
            <div class="card p-4">
              <p class="text-sm text-slate-500">{{ k.label }}</p>
              <p class="mt-1 text-3xl font-semibold text-slate-900">{{ k.value }}</p>
              <p class="mt-1 text-xs text-slate-500">{{ k.hint }}</p>
            </div>
          }
        </section>

        <div class="mt-6 grid gap-6 lg:grid-cols-3">
          <section class="card p-5 lg:col-span-2">
            <h2 class="font-semibold">Applications sent per week</h2>
            <p class="mb-2 text-sm text-slate-500">Last 12 weeks, by the date you applied</p>
            <app-weekly-chart [weeks]="p.weekly" />
          </section>

          <section class="card p-5">
            <h2 class="font-semibold">Funnel</h2>
            <p class="mb-4 text-sm text-slate-500">Applications that reached each stage</p>
            <ul class="space-y-3">
              @for (f of p.funnel; track f.stage) {
                <li>
                  <div class="mb-1 flex items-baseline justify-between text-sm">
                    <span>{{ stageLabels[f.stage] }}</span>
                    <span class="text-slate-600 tabular-nums"
                      >{{ f.count }}
                      @if (f.pct !== null) {
                        <span class="text-slate-400">· {{ f.pct }}%</span>
                      }
                    </span>
                  </div>
                  <div
                    class="h-2 overflow-hidden rounded-full bg-brand-100"
                    role="meter"
                    [attr.aria-label]="stageLabels[f.stage]"
                    [attr.aria-valuenow]="f.pct ?? 0"
                    aria-valuemin="0"
                    aria-valuemax="100"
                  >
                    <div
                      class="h-full rounded-full bg-brand-600"
                      [style.width.%]="f.pct ?? 0"
                    ></div>
                  </div>
                </li>
              }
            </ul>
            <p class="mt-4 text-xs text-slate-500">
              Rejected applications still count for the stages their rounds show they reached.
            </p>
          </section>
        </div>

        <section class="card mt-6 p-5">
          <h2 class="font-semibold">This week</h2>
          <p class="mb-3 text-sm text-slate-500">Rounds in the next 7 days</p>
          @if (upcoming().length === 0) {
            <p class="text-sm text-slate-500">
              Nothing scheduled. Add rounds from an application's page.
            </p>
          } @else {
            <ul class="divide-y divide-slate-100">
              @for (r of upcoming(); track r.id) {
                <li>
                  <a
                    [routerLink]="['/applications', r.applicationId]"
                    class="-mx-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-2 py-2.5 hover:bg-slate-50"
                  >
                    <time
                      [attr.datetime]="r.scheduledAt"
                      class="w-full text-sm font-medium text-slate-900 sm:w-36 sm:shrink-0"
                      >{{ r.scheduledAt | date: 'EEE d MMM, HH:mm' }}</time
                    >
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-sm font-medium"
                        >{{ r.company }} · {{ r.roleTitle }}</span
                      >
                      <span class="text-xs text-slate-500">
                        {{ r.title }}
                        @if (r.title !== roundLabels[r.roundType]) {
                          ({{ roundLabels[r.roundType] }})
                        }
                        @if (r.durationMin) {
                          · {{ r.durationMin }} min
                        }
                      </span>
                    </span>
                    <span class="chip" [class]="statusMeta[r.applicationStatus].badge">{{
                      statusMeta[r.applicationStatus].label
                    }}</span>
                  </a>
                </li>
              }
            </ul>
          }
        </section>
      }
    } @else if (!error()) {
      <p class="py-20 text-center text-slate-400">Loading…</p>
    }
  `,
})
export class Dashboard implements OnInit {
  private readonly api = inject(InsightsApi);

  protected readonly stageLabels = STAGE_LABELS;
  protected readonly roundLabels = ROUND_TYPE_LABELS;
  protected readonly statusMeta = STATUS_META;
  protected readonly pipeline = signal<Pipeline | null>(null);
  protected readonly upcoming = signal<UpcomingRound[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly kpis = computed(() => {
    const p = this.pipeline();
    if (!p) return [];
    const active = p.total - p.byStatus.rejected - p.byStatus.wishlist;
    const interview = p.funnel.find((f) => f.stage === 'interview');
    return [
      { label: 'Applications', value: p.total, hint: `${active} active` },
      {
        label: 'Response rate',
        value: p.responseRate === null ? '—' : `${p.responseRate}%`,
        hint: 'heard back, rejections included',
      },
      {
        label: 'Reached interview',
        value: interview?.pct == null ? '—' : `${interview.pct}%`,
        hint: `${interview?.count ?? 0} of ${p.funnel[0].count} applied`,
      },
      {
        label: 'Days to first round',
        value: p.medianDaysToFirstRound === null ? '—' : formatDays(p.medianDaysToFirstRound),
        hint:
          p.firstRoundSample > 0
            ? `median of ${p.firstRoundSample} application${p.firstRoundSample === 1 ? '' : 's'}`
            : 'no rounds scheduled yet',
      },
    ];
  });

  ngOnInit(): void {
    forkJoin({ pipeline: this.api.pipeline(), upcoming: this.api.upcoming(7) }).subscribe({
      next: ({ pipeline, upcoming }) => {
        this.pipeline.set(pipeline);
        this.upcoming.set(upcoming);
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
  }
}

/** 4 → "4", 4.5 → "4.5". */
export function formatDays(days: number): string {
  return Number.isInteger(days) ? String(days) : days.toFixed(1);
}
