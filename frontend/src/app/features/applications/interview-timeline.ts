import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { errorMessage } from '../../core/api/error-message';
import { RoundsApi } from '../../core/api/rounds.api';
import { Round, ROUND_OUTCOMES, ROUND_TYPES, RoundInput } from '../../core/models';
import { fromLocalInput, OUTCOME_META, ROUND_TYPE_LABELS, toLocalInput } from '../../shared/rounds';

/** Editing state: null = just the list, 'new' = add form at the bottom, number = editing that round. */
type Editing = null | 'new' | number;

@Component({
  selector: 'app-interview-timeline',
  imports: [ReactiveFormsModule, DatePipe, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section class="card p-5" aria-labelledby="timeline-heading">
      <div class="mb-4 flex items-center gap-3">
        <h2 id="timeline-heading" class="font-semibold">Interview rounds</h2>
        @if (editing() === null) {
          <button type="button" class="btn-secondary ml-auto py-1.5" (click)="startAdd()">
            + Add round
          </button>
        }
      </div>

      @if (error()) {
        <p class="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
          {{ error() }}
        </p>
      }

      @if (rounds().length === 0 && editing() !== 'new') {
        <p class="text-sm text-slate-500">
          No rounds yet. Add the recruiter call, online assessment or interviews as they get
          scheduled.
        </p>
      }

      <ol class="relative space-y-4 border-l border-slate-200 pl-5">
        @for (r of rounds(); track r.id) {
          <li class="relative">
            <span
              class="absolute top-1.5 -left-[1.6rem] h-3 w-3 rounded-full ring-4 ring-white"
              [class]="outcomeMeta[r.outcome].dot"
              aria-hidden="true"
            ></span>
            @if (editing() === r.id) {
              <ng-container *ngTemplateOutlet="roundForm" />
            } @else {
              <div class="flex flex-wrap items-start gap-x-3 gap-y-1">
                <div class="min-w-0 flex-1">
                  <p class="text-xs text-slate-500">
                    @if (r.scheduledAt) {
                      <time [attr.datetime]="r.scheduledAt">{{
                        r.scheduledAt | date: 'EEE d MMM y, HH:mm'
                      }}</time>
                    } @else {
                      Not scheduled yet
                    }
                    @if (r.durationMin) {
                      · {{ r.durationMin }} min
                    }
                  </p>
                  <p class="font-medium">{{ r.title }}</p>
                  @if (r.title !== typeLabels[r.roundType]) {
                    <p class="text-xs text-slate-500">{{ typeLabels[r.roundType] }}</p>
                  }
                  @if (r.notes) {
                    <p class="mt-1 text-sm whitespace-pre-line text-slate-600">{{ r.notes }}</p>
                  }
                </div>
                <span class="chip" [class]="outcomeMeta[r.outcome].badge">{{
                  outcomeMeta[r.outcome].label
                }}</span>
                <div class="flex gap-1">
                  <button
                    type="button"
                    class="btn-ghost py-1 text-xs"
                    [attr.aria-label]="'Edit ' + r.title"
                    (click)="startEdit(r)"
                    [disabled]="editing() !== null"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    class="btn-ghost py-1 text-xs text-rose-600 hover:text-rose-700 dark:text-rose-400"
                    [attr.aria-label]="'Delete ' + r.title"
                    (click)="remove(r)"
                    [disabled]="editing() !== null"
                  >
                    Delete
                  </button>
                </div>
              </div>
            }
          </li>
        }
        @if (editing() === 'new') {
          <li class="relative">
            <span
              class="absolute top-1.5 -left-[1.6rem] h-3 w-3 rounded-full bg-brand-500 ring-4 ring-white"
              aria-hidden="true"
            ></span>
            <ng-container *ngTemplateOutlet="roundForm" />
          </li>
        }
      </ol>

      <ng-template #roundForm>
        <form
          [formGroup]="form"
          (ngSubmit)="save()"
          class="space-y-3 rounded-lg bg-slate-50 p-3"
          novalidate
        >
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label class="label" for="roundType">Type</label>
              <select id="roundType" class="input" formControlName="roundType">
                @for (t of roundTypes; track t) {
                  <option [value]="t">{{ typeLabels[t] }}</option>
                }
              </select>
            </div>
            <div>
              <label class="label" for="roundTitle">Title</label>
              <input
                id="roundTitle"
                class="input"
                formControlName="title"
                [placeholder]="typeLabels[form.controls.roundType.value]"
              />
            </div>
            <div>
              <label class="label" for="scheduledAt">Date &amp; time</label>
              <input
                id="scheduledAt"
                type="datetime-local"
                class="input"
                formControlName="scheduledAt"
              />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="label" for="durationMin">Minutes</label>
                <input
                  id="durationMin"
                  type="number"
                  min="1"
                  max="1440"
                  class="input"
                  formControlName="durationMin"
                />
              </div>
              <div>
                <label class="label" for="outcome">Outcome</label>
                <select id="outcome" class="input" formControlName="outcome">
                  @for (o of outcomes; track o) {
                    <option [value]="o">{{ outcomeMeta[o].label }}</option>
                  }
                </select>
              </div>
            </div>
          </div>
          <div>
            <label class="label" for="roundNotes">Notes</label>
            <textarea
              id="roundNotes"
              rows="2"
              class="input"
              formControlName="notes"
              placeholder="Interviewer, topics, how it went…"
            ></textarea>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn-secondary py-1.5" (click)="cancel()">Cancel</button>
            <button type="submit" class="btn-primary py-1.5" [disabled]="saving()">
              {{ saving() ? 'Saving…' : editing() === 'new' ? 'Add round' : 'Save' }}
            </button>
          </div>
        </form>
      </ng-template>
    </section>
  `,
})
export class InterviewTimeline implements OnInit {
  readonly applicationId = input.required<number>();
  /** Emitted after a round is created, so the page can suggest moving the application along. */
  readonly roundAdded = output<Round>();

  private readonly api = inject(RoundsApi);

  protected readonly roundTypes = ROUND_TYPES;
  protected readonly outcomes = ROUND_OUTCOMES;
  protected readonly typeLabels = ROUND_TYPE_LABELS;
  protected readonly outcomeMeta = OUTCOME_META;

  protected readonly rounds = signal<Round[]>([]);
  protected readonly editing = signal<Editing>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    roundType: this.roundTypes[0] as Round['roundType'],
    title: '',
    scheduledAt: '',
    durationMin: null as number | null,
    outcome: 'pending' as Round['outcome'],
    notes: '',
  });

  ngOnInit(): void {
    this.api.list(this.applicationId()).subscribe({
      next: (rounds) => this.rounds.set(rounds),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected startAdd(): void {
    this.form.reset();
    this.error.set(null);
    this.editing.set('new');
  }

  protected startEdit(r: Round): void {
    this.form.setValue({
      roundType: r.roundType,
      title: r.title,
      scheduledAt: toLocalInput(r.scheduledAt),
      durationMin: r.durationMin,
      outcome: r.outcome,
      notes: r.notes ?? '',
    });
    this.error.set(null);
    this.editing.set(r.id);
  }

  protected cancel(): void {
    this.editing.set(null);
  }

  protected save(): void {
    const v = this.form.getRawValue();
    const input: RoundInput = {
      roundType: v.roundType,
      scheduledAt: fromLocalInput(v.scheduledAt),
      durationMin: v.durationMin || null,
      outcome: v.outcome,
      notes: v.notes.trim() || null,
    };
    // An empty title on create lets the API default it to the round type's label.
    const title = v.title.trim();
    if (title) input.title = title;
    else if (this.editing() !== 'new') input.title = ROUND_TYPE_LABELS[v.roundType];

    const editing = this.editing();
    const request =
      editing === 'new'
        ? this.api.create(this.applicationId(), input)
        : this.api.update(editing as number, input);

    this.saving.set(true);
    request.subscribe({
      next: (saved) => {
        this.rounds.update((list) => sortRounds([...list.filter((r) => r.id !== saved.id), saved]));
        if (editing === 'new') this.roundAdded.emit(saved);
        this.editing.set(null);
        this.saving.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.saving.set(false);
      },
    });
  }

  /** Optimistic delete with rollback. */
  protected remove(r: Round): void {
    const before = this.rounds();
    this.rounds.set(before.filter((x) => x.id !== r.id));
    this.api.delete(r.id).subscribe({
      error: (err) => {
        this.rounds.set(before);
        this.error.set(errorMessage(err));
      },
    });
  }
}

/** Same order as the API: by date, unscheduled rounds last. */
export function sortRounds(rounds: Round[]): Round[] {
  return [...rounds].sort((a, b) => {
    if (a.scheduledAt === b.scheduledAt) return a.id - b.id;
    if (!a.scheduledAt) return 1;
    if (!b.scheduledAt) return -1;
    return a.scheduledAt.localeCompare(b.scheduledAt);
  });
}
