import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { ApplicationsApi } from '../../core/api/applications.api';
import { errorMessage } from '../../core/api/error-message';
import { SkillsApi } from '../../core/api/skills.api';
import { ApplicationInput, ApplicationStatus, ExtractedSkill, STATUSES } from '../../core/models';
import { STATUS_META } from '../../shared/status';

@Component({
  selector: 'app-application-form',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-3xl">
      <a
        [routerLink]="id() ? ['/applications', id()] : '/board'"
        class="text-sm text-slate-500 hover:text-slate-800"
        >← Back</a
      >
      <h1 class="mt-2 mb-6 text-xl font-semibold">
        {{ id() ? 'Edit application' : 'Add application' }}
      </h1>

      <form [formGroup]="form" (ngSubmit)="save()" class="card space-y-5 p-6" novalidate>
        @if (error()) {
          <p class="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
            {{ error() }}
          </p>
        }

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="company">Company *</label>
            <input id="company" class="input" formControlName="company" />
            @if (showError('company')) {
              <p class="field-error">Company is required.</p>
            }
          </div>
          <div>
            <label class="label" for="roleTitle">Role *</label>
            <input id="roleTitle" class="input" formControlName="roleTitle" />
            @if (showError('roleTitle')) {
              <p class="field-error">Role is required.</p>
            }
          </div>
          <div>
            <label class="label" for="status">Stage</label>
            <select id="status" class="input" formControlName="status">
              @for (s of statuses; track s) {
                <option [value]="s">{{ meta[s].label }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="appliedAt">Applied on</label>
            <input id="appliedAt" type="date" class="input" formControlName="appliedAt" />
          </div>
          <div>
            <label class="label" for="location">Location</label>
            <input
              id="location"
              class="input"
              formControlName="location"
              placeholder="e.g. Singapore (Hybrid)"
            />
          </div>
          <div>
            <label class="label" for="jobUrl">Job posting URL</label>
            <input
              id="jobUrl"
              type="url"
              class="input"
              formControlName="jobUrl"
              placeholder="https://…"
            />
          </div>
          <div>
            <label class="label" for="salaryMin">Salary from (monthly)</label>
            <input id="salaryMin" type="number" min="0" class="input" formControlName="salaryMin" />
          </div>
          <div>
            <label class="label" for="salaryMax">Salary to (monthly)</label>
            <input id="salaryMax" type="number" min="0" class="input" formControlName="salaryMax" />
          </div>
        </div>

        <div>
          <label class="label" for="jdText">Job description</label>
          <textarea
            id="jdText"
            rows="9"
            class="input font-mono text-xs"
            formControlName="jdText"
            placeholder="Paste the full job description here — skills are detected automatically."
          ></textarea>
          <div class="mt-2 min-h-6">
            @if (detected().length) {
              <p class="mb-1.5 text-xs font-medium text-slate-500">
                Detected {{ detected().length }} skills
              </p>
              <div class="flex flex-wrap gap-1.5">
                @for (s of detected(); track s.slug) {
                  <span class="chip bg-brand-50 text-brand-700">
                    {{ s.name }}
                    @if (s.mentions > 1) {
                      <span class="text-brand-500">×{{ s.mentions }}</span>
                    }
                  </span>
                }
              </div>
            }
          </div>
        </div>

        <div>
          <label class="label" for="notes">Notes</label>
          <textarea
            id="notes"
            rows="3"
            class="input"
            formControlName="notes"
            placeholder="Recruiter, referral, thoughts…"
          ></textarea>
        </div>

        <div class="flex justify-end gap-2">
          <a [routerLink]="id() ? ['/applications', id()] : '/board'" class="btn-secondary"
            >Cancel</a
          >
          <button type="submit" class="btn-primary" [disabled]="saving()">
            {{ saving() ? 'Saving…' : 'Save' }}
          </button>
        </div>
      </form>
    </div>
  `,
})
export class ApplicationForm implements OnInit {
  /** Bound from the `:id` route param (withComponentInputBinding). Undefined on /applications/new. */
  readonly id = input<number | undefined, string | undefined>(undefined, {
    transform: (v) => (v ? Number(v) : undefined),
  });

  private readonly api = inject(ApplicationsApi);
  private readonly skillsApi = inject(SkillsApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = STATUSES;
  protected readonly meta = STATUS_META;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly detected = signal<ExtractedSkill[]>([]);

  protected readonly form = inject(NonNullableFormBuilder).group({
    company: ['', [Validators.required, Validators.maxLength(150)]],
    roleTitle: ['', [Validators.required, Validators.maxLength(150)]],
    status: ['wishlist' as ApplicationStatus],
    appliedAt: [''],
    location: [''],
    jobUrl: [''],
    salaryMin: [null as number | null],
    salaryMax: [null as number | null],
    jdText: [''],
    notes: [''],
  });

  ngOnInit(): void {
    // Live skill preview while typing/pasting the JD (debounced so we don't spam the API).
    this.form.controls.jdText.valueChanges
      .pipe(
        debounceTime(400),
        distinctUntilChanged(),
        switchMap((text) => (text.trim() ? this.skillsApi.extract(text) : of([]))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((skills) => this.detected.set(skills));

    const id = this.id();
    if (id) {
      this.api.get(id).subscribe({
        next: (app) => {
          this.form.patchValue({
            company: app.company,
            roleTitle: app.roleTitle,
            status: app.status,
            appliedAt: app.appliedAt ?? '',
            location: app.location ?? '',
            jobUrl: app.jobUrl ?? '',
            salaryMin: app.salaryMin,
            salaryMax: app.salaryMax,
            jdText: app.jdText ?? '',
            notes: app.notes ?? '',
          });
        },
        error: (err) => this.error.set(errorMessage(err)),
      });
    }
  }

  protected showError(control: 'company' | 'roleTitle'): boolean {
    const c = this.form.controls[control];
    return c.invalid && (c.touched || c.dirty);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const input: ApplicationInput = {
      ...v,
      appliedAt: v.appliedAt || null,
      salaryMin: v.salaryMin ?? null,
      salaryMax: v.salaryMax ?? null,
    };
    this.saving.set(true);
    this.error.set(null);
    const id = this.id();
    const request$ = id ? this.api.update(id, input) : this.api.create(input);
    request$.subscribe({
      next: (app) => void this.router.navigate(['/applications', app.id]),
      error: (err) => {
        this.error.set(errorMessage(err));
        this.saving.set(false);
      },
    });
  }
}
