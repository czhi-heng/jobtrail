import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { errorMessage } from '../../core/api/error-message';
import { SkillsApi } from '../../core/api/skills.api';
import { Skill, SkillCategory, SkillInsights } from '../../core/models';
import { RatingInput } from '../../shared/rating-input';

const CATEGORY_LABELS: Record<SkillCategory, string> = {
  language: 'Languages',
  frontend: 'Frontend',
  backend: 'Backend',
  database: 'Databases',
  devops: 'DevOps',
  cloud: 'Cloud',
  testing: 'Testing',
  practice: 'Practices',
};

@Component({
  selector: 'app-skill-radar',
  imports: [RatingInput, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-6">
      <h1 class="text-xl font-semibold">Skill Radar</h1>
      <p class="text-sm text-slate-500">
        What your target jobs keep asking for vs. how confident you are. Highest gap = study it
        next.
      </p>
    </div>

    @if (welcome()) {
      <div class="mb-6 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm text-brand-700">
        <strong>Welcome!</strong> Start by rating the skills you already have below, then
        <a routerLink="/applications/new" class="font-medium underline"
          >add your first application</a
        >.
      </div>
    }

    @if (error()) {
      <p class="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
        {{ error() }}
      </p>
    }

    @if (insights(); as data) {
      <!-- Focus next -->
      @if (data.focusNext.length) {
        <section class="mb-8 grid gap-4 sm:grid-cols-3">
          @for (s of data.focusNext; track s.id; let i = $index) {
            <div class="card p-4">
              <p class="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                Focus #{{ i + 1 }}
              </p>
              <p class="mt-1 text-lg font-semibold">{{ s.name }}</p>
              <p class="text-sm text-slate-500">
                In {{ s.demand }} of {{ data.totalApplications }} jobs · you:
                {{ s.rating ? s.rating + '/5' : 'unrated' }}
              </p>
            </div>
          }
        </section>
      }

      <!-- Demand table -->
      <section class="card mb-8 overflow-hidden">
        <header class="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-3">
          <h2 class="font-semibold">Demand across {{ data.totalApplications }} applications</h2>
          <label class="ml-auto flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              [checked]="includeRejected()"
              (change)="toggleRejected()"
              class="rounded"
            />
            Include rejected
          </label>
        </header>

        @if (data.skills.length === 0) {
          <p class="p-5 text-sm text-slate-500">
            No data yet —
            <a
              routerLink="/applications/new"
              class="text-brand-600 hover:underline dark:text-brand-400"
              >add an application with a job description</a
            >.
          </p>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                <tr>
                  <th class="px-5 py-2 font-medium">Skill</th>
                  <th class="px-5 py-2 font-medium">Demand</th>
                  <th class="px-5 py-2 font-medium">Your confidence</th>
                  <th class="px-5 py-2 text-right font-medium">Gap</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (s of data.skills; track s.id) {
                  <tr>
                    <td class="px-5 py-2.5 font-medium whitespace-nowrap">{{ s.name }}</td>
                    <td class="px-5 py-2.5">
                      <div class="flex items-center gap-2">
                        <div class="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                          <div
                            class="h-full rounded-full bg-brand-500"
                            [style.width.%]="s.demandPct"
                          ></div>
                        </div>
                        <span class="text-xs text-slate-500">{{ s.demandPct }}%</span>
                      </div>
                    </td>
                    <td class="px-5 py-2.5">
                      <app-rating-input
                        [value]="s.rating"
                        [label]="s.name"
                        (changed)="rate(s.id, $event)"
                      />
                    </td>
                    <td class="px-5 py-2.5 text-right">
                      <span class="chip" [class]="gapClass(s.gapScore)">{{ s.gapScore }}</span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    }

    <!-- Full skill profile -->
    <section class="card p-5">
      <h2 class="mb-1 font-semibold">Your skill profile</h2>
      <p class="mb-5 text-sm text-slate-500">
        1 = beginner · 5 = expert. Click the current level again to clear it.
      </p>
      <div class="grid gap-x-10 gap-y-6 md:grid-cols-2">
        @for (group of grouped(); track group.category) {
          <div>
            <h3 class="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
              {{ group.label }}
            </h3>
            <ul class="space-y-1.5">
              @for (s of group.skills; track s.id) {
                <li class="flex items-center justify-between gap-3 text-sm">
                  <span>{{ s.name }}</span>
                  <app-rating-input
                    [value]="ratings()[s.id] ?? null"
                    [label]="s.name"
                    (changed)="rate(s.id, $event)"
                  />
                </li>
              }
            </ul>
          </div>
        }
      </div>
    </section>
  `,
})
export class SkillRadar implements OnInit {
  /** ?welcome=1 after registration (bound via withComponentInputBinding). */
  readonly welcome = input(false, { transform: (v: string | boolean | undefined) => !!v });

  private readonly api = inject(SkillsApi);

  protected readonly insights = signal<SkillInsights | null>(null);
  protected readonly dictionary = signal<Skill[]>([]);
  protected readonly ratings = signal<Record<number, number>>({});
  protected readonly includeRejected = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly grouped = computed(() => {
    const groups = new Map<SkillCategory, Skill[]>();
    for (const s of this.dictionary())
      groups.set(s.category, [...(groups.get(s.category) ?? []), s]);
    return [...groups].map(([category, skills]) => ({
      category,
      label: CATEGORY_LABELS[category],
      skills,
    }));
  });

  ngOnInit(): void {
    forkJoin({ dictionary: this.api.dictionary(), mine: this.api.mine() }).subscribe({
      next: ({ dictionary, mine }) => {
        this.dictionary.set(dictionary);
        this.ratings.set(Object.fromEntries(mine.map((s) => [s.id, s.rating])));
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
    this.loadInsights();
  }

  protected toggleRejected(): void {
    this.includeRejected.update((v) => !v);
    this.loadInsights();
  }

  protected rate(skillId: number, rating: number | null): void {
    const previous = this.ratings();
    // Optimistic: update the UI immediately, roll back on failure.
    this.ratings.update((r) => {
      const next = { ...r };
      if (rating === null) delete next[skillId];
      else next[skillId] = rating;
      return next;
    });
    this.api.rate([{ skillId, rating }]).subscribe({
      next: () => this.loadInsights(),
      error: (err) => {
        this.ratings.set(previous);
        this.error.set(errorMessage(err));
      },
    });
  }

  protected gapClass(score: number): string {
    if (score >= 60) return 'bg-rose-100 text-rose-700';
    if (score >= 30) return 'bg-amber-100 text-amber-800';
    return 'bg-emerald-100 text-emerald-800';
  }

  private loadInsights(): void {
    this.api.insights(this.includeRejected()).subscribe({
      next: (data) => this.insights.set(data),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }
}
