import {
  CdkDrag,
  CdkDragDrop,
  CdkDropList,
  CdkDropListGroup,
  moveItemInArray,
  transferArrayItem,
} from '@angular/cdk/drag-drop';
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
import { ApplicationsApi } from '../../core/api/applications.api';
import { errorMessage } from '../../core/api/error-message';
import { Application, ApplicationStatus, STATUSES } from '../../core/models';
import { STATUS_META } from '../../shared/status';

type Columns = Record<ApplicationStatus, Application[]>;

const emptyColumns = (): Columns =>
  Object.fromEntries(STATUSES.map((s) => [s, [] as Application[]])) as unknown as Columns;

@Component({
  selector: 'app-board',
  imports: [CdkDropListGroup, CdkDropList, CdkDrag, RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-5 flex flex-wrap items-center gap-3">
      <div>
        <h1 class="text-xl font-semibold">Application board</h1>
        <p class="text-sm text-slate-500">
          {{ total() }} applications · drag cards to update their stage
        </p>
      </div>
      <div class="ml-auto flex w-full gap-2 sm:w-auto">
        <input
          type="search"
          class="input sm:w-64"
          placeholder="Search company or role…"
          aria-label="Search applications"
          [value]="search()"
          (input)="search.set($any($event.target).value)"
        />
        <a routerLink="/applications/new" class="btn-primary shrink-0">+ Add</a>
      </div>
    </div>

    @if (error()) {
      <p class="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
        {{ error() }}
      </p>
    }

    @if (loading()) {
      <p class="py-20 text-center text-slate-400">Loading your board…</p>
    } @else if (total() === 0) {
      <div class="card mx-auto max-w-md p-10 text-center">
        <h2 class="text-lg font-semibold">No applications yet</h2>
        <p class="mt-1 text-sm text-slate-500">
          Add a job and paste its description — JobTrail will pull out the skills it needs.
        </p>
        <a routerLink="/applications/new" class="btn-primary mt-5">Add your first application</a>
      </div>
    } @else {
      @if (search()) {
        <p class="mb-3 text-xs text-slate-500">Drag and drop is paused while searching.</p>
      }
      <div cdkDropListGroup class="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4">
        @for (status of statuses; track status) {
          <section class="flex w-72 shrink-0 snap-start flex-col rounded-xl bg-slate-100/80 p-3">
            <header class="mb-3 flex items-center gap-2 px-1">
              <span class="h-2.5 w-2.5 rounded-full" [class]="meta[status].dot"></span>
              <h2 class="text-sm font-semibold text-slate-700">{{ meta[status].label }}</h2>
              <span class="ml-auto text-xs text-slate-500">{{ visible()[status].length }}</span>
            </header>

            <div
              cdkDropList
              [id]="status"
              [cdkDropListData]="status"
              [cdkDropListDisabled]="!!search()"
              (cdkDropListDropped)="drop($event)"
              class="flex min-h-24 flex-1 flex-col gap-2"
            >
              @for (app of visible()[status]; track app.id) {
                <a
                  cdkDrag
                  [cdkDragData]="app"
                  [routerLink]="['/applications', app.id]"
                  class="card block cursor-grab p-3 transition-shadow hover:shadow-md active:cursor-grabbing"
                >
                  <p class="font-medium text-slate-900">{{ app.company }}</p>
                  <p class="text-sm text-slate-600">{{ app.roleTitle }}</p>
                  <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    @if (app.location) {
                      <span>{{ app.location }}</span>
                    }
                    @if (app.appliedAt) {
                      <span>· {{ app.appliedAt | date: 'd MMM' }}</span>
                    }
                    @if (app.skillCount) {
                      <span class="chip ml-auto bg-brand-50 text-brand-700"
                        >{{ app.skillCount }} skills</span
                      >
                    }
                  </div>
                </a>
              } @empty {
                <p
                  class="rounded-lg border border-dashed border-slate-300 py-6 text-center text-xs text-slate-400"
                >
                  Drop here
                </p>
              }
            </div>
          </section>
        }
      </div>
    }
  `,
  styles: `
    .cdk-drag-preview {
      box-shadow: 0 10px 25px -5px rgb(0 0 0 / 0.15);
      transform: rotate(2deg);
    }
    .cdk-drag-placeholder {
      opacity: 0.35;
    }
    .cdk-drag-animating,
    .cdk-drop-list-dragging .cdk-drag:not(.cdk-drag-placeholder) {
      transition: transform 200ms cubic-bezier(0, 0, 0.2, 1);
    }
  `,
})
export class Board implements OnInit {
  private readonly api = inject(ApplicationsApi);

  protected readonly statuses = STATUSES;
  protected readonly meta = STATUS_META;
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly search = signal('');
  private readonly columns = signal<Columns>(emptyColumns());

  protected readonly total = computed(() =>
    STATUSES.reduce((n, s) => n + this.columns()[s].length, 0),
  );

  /** Client-side search: the whole board is already loaded, so filtering locally is instant. */
  protected readonly visible = computed<Columns>(() => {
    const term = this.search().trim().toLowerCase();
    if (!term) return this.columns();
    const filtered = emptyColumns();
    for (const s of STATUSES) {
      filtered[s] = this.columns()[s].filter((a) =>
        `${a.company} ${a.roleTitle}`.toLowerCase().includes(term),
      );
    }
    return filtered;
  });

  ngOnInit(): void {
    this.api.list({ sort: 'position', limit: 200 }).subscribe({
      next: ({ data }) => {
        const cols = emptyColumns();
        for (const app of data) cols[app.status].push(app);
        this.columns.set(cols);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  /** Optimistic update: move the card locally first, then persist; roll back if the API call fails. */
  protected drop(event: CdkDragDrop<ApplicationStatus>): void {
    const from = event.previousContainer.data;
    const to = event.container.data;
    if (from === to && event.previousIndex === event.currentIndex) return;

    const snapshot = this.columns();
    const next: Columns = { ...snapshot, [from]: [...snapshot[from]], [to]: [...snapshot[to]] };
    const app = next[from][event.previousIndex];

    if (from === to) {
      moveItemInArray(next[to], event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(next[from], next[to], event.previousIndex, event.currentIndex);
      next[to][event.currentIndex] = { ...app, status: to };
    }
    this.columns.set(next);
    this.error.set(null);

    this.api.move(app.id, to, event.currentIndex).subscribe({
      error: (err) => {
        this.columns.set(snapshot);
        this.error.set(`Couldn't move "${app.company}": ${errorMessage(err)}`);
      },
    });
  }
}
