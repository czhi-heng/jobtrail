import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { Pipeline } from '../../core/models';

type Week = Pipeline['weekly'][number];

/** Smallest "nice" axis maximum ≥ value (1, 2, 5, 10, 20, 50 …), so the top gridline reads cleanly. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 5, 10]) if (step * magnitude >= value) return step * magnitude;
  return 10 * magnitude;
}

/**
 * Applications per week as a column chart, in plain HTML/CSS. One series, so no legend:
 * the card title names it. Each column is focusable and shows its value on hover/focus;
 * the same numbers are in the table view below the chart.
 */
@Component({
  selector: 'app-weekly-chart',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative pt-6 pl-6">
      <!-- Recessive axis: a hairline at the top value and the baseline. -->
      <div class="pointer-events-none absolute inset-x-0 top-6 bottom-6 pl-6" aria-hidden="true">
        <div class="absolute inset-x-6 top-0 border-t border-slate-100"></div>
        <span class="absolute top-0 left-0 -translate-y-1/2 text-xs text-slate-400 tabular-nums">{{
          axisMax()
        }}</span>
        <span class="absolute bottom-0 left-0 translate-y-1/2 text-xs text-slate-400">0</span>
      </div>

      <div
        class="relative flex h-44 items-end gap-0.5 border-b border-slate-200"
        role="list"
        aria-label="Applications per week, last 12 weeks"
      >
        @for (w of weeks(); track w.weekStart; let i = $index; let last = $last) {
          <div class="relative flex h-full flex-1 justify-center" role="listitem">
            <button
              type="button"
              class="group flex h-full w-full cursor-default items-end justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-brand-600"
              [attr.aria-label]="label(w)"
              (pointerenter)="active.set(i)"
              (pointerleave)="active.set(null)"
              (focus)="active.set(i)"
              (blur)="active.set(null)"
            >
              <span
                class="block w-full max-w-6 rounded-t transition-colors"
                [class]="active() === i ? 'bg-brand-700' : 'bg-brand-600'"
                [style.height.%]="(w.applications / axisMax()) * 100"
              ></span>
            </button>
            <!-- Selective direct label: only this week's value sits on its column. -->
            @if (last && w.applications > 0 && active() !== i) {
              <span
                class="pointer-events-none absolute -translate-y-full pb-1 text-xs font-medium text-slate-700"
                [style.bottom.%]="(w.applications / axisMax()) * 100"
                >{{ w.applications }}</span
              >
            }
            @if (active() === i) {
              <div
                class="pointer-events-none absolute z-10 -translate-y-full rounded-md border border-slate-200 bg-white px-2 py-1 text-center whitespace-nowrap shadow-sm"
                [style.bottom.%]="(w.applications / axisMax()) * 100"
                role="tooltip"
              >
                <strong class="block text-sm text-slate-900">{{ w.applications }}</strong>
                <span class="text-xs text-slate-500"
                  >week of {{ w.weekStart | date: 'd MMM' }}</span
                >
              </div>
            }
          </div>
        }
      </div>

      <div class="mt-1 flex gap-0.5 text-xs text-slate-400" aria-hidden="true">
        @for (w of weeks(); track w.weekStart; let i = $index; let last = $last) {
          <span class="flex-1 text-center whitespace-nowrap">
            {{ last ? 'This wk' : i % 3 === 2 ? (w.weekStart | date: 'd MMM') : '' }}
          </span>
        }
      </div>
    </div>

    <details class="mt-3 text-sm">
      <summary class="cursor-pointer text-slate-500 hover:text-slate-800">Show as table</summary>
      <table class="mt-2 w-full text-left">
        <thead class="text-xs text-slate-500">
          <tr>
            <th scope="col" class="py-1 font-medium">Week starting</th>
            <th scope="col" class="py-1 text-right font-medium">Applications</th>
          </tr>
        </thead>
        <tbody class="tabular-nums">
          @for (w of weeks(); track w.weekStart) {
            <tr class="border-t border-slate-100">
              <td class="py-1">{{ w.weekStart | date: 'EEE d MMM y' }}</td>
              <td class="py-1 text-right">{{ w.applications }}</td>
            </tr>
          }
        </tbody>
      </table>
    </details>
  `,
})
export class WeeklyChart {
  readonly weeks = input.required<Week[]>();

  protected readonly active = signal<number | null>(null);
  protected readonly axisMax = computed(() =>
    niceMax(Math.max(0, ...this.weeks().map((w) => w.applications))),
  );

  protected label(w: Week): string {
    const day = new Date(`${w.weekStart}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
    return `Week of ${day}: ${w.applications} application${w.applications === 1 ? '' : 's'}`;
  }
}
