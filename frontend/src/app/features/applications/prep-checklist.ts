import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessage } from '../../core/api/error-message';
import { PrepApi } from '../../core/api/prep.api';
import { PrepItem } from '../../core/models';

@Component({
  selector: 'app-prep-checklist',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section class="card p-5" aria-labelledby="prep-heading">
      <div class="mb-3 flex items-baseline gap-3">
        <h2 id="prep-heading" class="font-semibold">Prep checklist</h2>
        @if (items().length > 0) {
          <span class="ml-auto text-sm text-slate-500">{{ doneCount() }}/{{ items().length }}</span>
        }
      </div>

      @if (items().length > 0) {
        <div
          class="mb-4 h-2 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-label="Prep progress"
          [attr.aria-valuenow]="progress()"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <div
            class="h-full rounded-full bg-emerald-500 transition-all"
            [style.width.%]="progress()"
          ></div>
        </div>
      }

      @if (notice()) {
        <p class="mb-3 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700" role="status">
          {{ notice() }}
        </p>
      }
      @if (error()) {
        <p class="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
          {{ error() }}
        </p>
      }

      <ul class="space-y-1">
        @for (item of items(); track item.id) {
          <li class="group flex items-center gap-3 rounded-md px-1 py-1 hover:bg-slate-50">
            <input
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300 accent-emerald-600"
              [id]="'prep-' + item.id"
              [checked]="item.done"
              (change)="toggle(item)"
            />
            <label
              [for]="'prep-' + item.id"
              class="flex-1 text-sm"
              [class.text-slate-400]="item.done"
              [class.line-through]="item.done"
              >{{ item.text }}</label
            >
            <button
              type="button"
              class="btn-ghost px-1.5 py-0.5 text-xs opacity-60 group-hover:opacity-100"
              [attr.aria-label]="'Remove ' + item.text"
              (click)="remove(item)"
            >
              ✕
            </button>
          </li>
        } @empty {
          <li class="text-sm text-slate-500">
            Nothing to prepare yet. Add your own to-dos, or turn the skill gaps above into a list.
          </li>
        }
      </ul>

      <form class="mt-4 flex gap-2" (ngSubmit)="add()">
        <label for="prep-new" class="sr-only">New checklist item</label>
        <input
          id="prep-new"
          name="text"
          class="input"
          maxlength="255"
          placeholder="e.g. Research the team's tech blog"
          [ngModel]="newText()"
          (ngModelChange)="newText.set($event)"
        />
        <button type="submit" class="btn-secondary shrink-0" [disabled]="!newText().trim()">
          Add
        </button>
      </form>
    </section>
  `,
})
export class PrepChecklist implements OnInit {
  readonly applicationId = input.required<number>();

  private readonly api = inject(PrepApi);

  protected readonly items = signal<PrepItem[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly doneCount = computed(() => this.items().filter((i) => i.done).length);
  protected readonly progress = computed(() =>
    this.items().length ? Math.round((this.doneCount() / this.items().length) * 100) : 0,
  );
  protected readonly newText = signal('');

  ngOnInit(): void {
    this.api.list(this.applicationId()).subscribe({
      next: (items) => this.items.set(items),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  /** Called by the detail page's "Add my gaps to checklist" button. */
  addFromGaps(): void {
    this.error.set(null);
    this.api.fromGaps(this.applicationId()).subscribe({
      next: ({ created, items }) => {
        this.items.set(items);
        this.notice.set(
          created === 0
            ? 'Your gaps are already on the list.'
            : `Added ${created} item${created === 1 ? '' : 's'} from your skill gaps.`,
        );
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected add(): void {
    const text = this.newText().trim();
    if (!text) return;
    this.api.create(this.applicationId(), text).subscribe({
      next: (item) => {
        this.items.update((list) => [...list, item]);
        this.newText.set('');
        this.notice.set(null);
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  /** Optimistic tick with rollback. */
  protected toggle(item: PrepItem): void {
    const flip = (done: boolean) =>
      this.items.update((list) => list.map((i) => (i.id === item.id ? { ...i, done } : i)));
    flip(!item.done);
    this.api.toggle(item.id).subscribe({
      error: (err) => {
        flip(item.done);
        this.error.set(errorMessage(err));
      },
    });
  }

  /** Optimistic delete with rollback. */
  protected remove(item: PrepItem): void {
    const before = this.items();
    this.items.set(before.filter((i) => i.id !== item.id));
    this.api.delete(item.id).subscribe({
      error: (err) => {
        this.items.set(before);
        this.error.set(errorMessage(err));
      },
    });
  }
}
