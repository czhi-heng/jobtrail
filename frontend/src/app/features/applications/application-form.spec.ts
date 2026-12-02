import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ApplicationDetail } from '../../core/models';
import { ApplicationForm } from './application-form';

const existing: ApplicationDetail = {
  id: 5,
  company: 'Acme',
  roleTitle: 'Backend Dev',
  status: 'interview',
  position: 0,
  jobUrl: 'https://acme.dev/jobs/1',
  location: 'Singapore',
  salaryMin: 5000,
  salaryMax: 7000,
  appliedAt: '2026-11-20',
  jdText: 'Node.js and MariaDB',
  notes: 'Referral from Jane',
  createdAt: '',
  updatedAt: '',
  skillGap: { matchPct: null, ratedCount: 0, skills: [] },
};

describe('ApplicationForm', () => {
  let backend: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => backend.verify());

  async function setup(id?: string) {
    const fixture = TestBed.createComponent(ApplicationForm);
    if (id) fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = <T extends HTMLElement = HTMLInputElement>(id: string) =>
      el.querySelector<T>(`#${id}`)!;
    const type = (id: string, value: string) => {
      const input = field(id);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
    };
    return { fixture, el, field, type, submit };
  }

  it('does not submit without company and role, and says why', async () => {
    const { el, submit } = await setup();
    await submit();
    backend.expectNone('/api/v1/applications');
    const errors = [...el.querySelectorAll('.field-error')].map((e) => e.textContent?.trim());
    expect(errors).toEqual(['Company is required.', 'Role is required.']);
  });

  it('creates an application, sending empty optional fields as null', async () => {
    const { type, submit } = await setup();
    type('company', 'Globex');
    type('roleTitle', 'Frontend Dev');
    await submit();

    const req = backend.expectOne('/api/v1/applications');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      company: 'Globex',
      roleTitle: 'Frontend Dev',
      status: 'wishlist',
      appliedAt: null,
      salaryMin: null,
    });
    req.flush({ data: { ...existing, id: 9 } });
    expect(navigate).toHaveBeenCalledWith(['/applications', 9]);
  });

  it('loads the application into the form in edit mode and saves with PATCH', async () => {
    const { fixture, field, type, submit } = await setup('5');
    backend.expectOne('/api/v1/applications/5').flush({ data: existing });
    await fixture.whenStable();

    expect(field('company').value).toBe('Acme');
    expect(field<HTMLSelectElement>('status').value).toBe('interview');
    expect(field('appliedAt').value).toBe('2026-11-20');
    expect(field('salaryMax').value).toBe('7000');
    expect(field<HTMLTextAreaElement>('notes').value).toBe('Referral from Jane');

    type('roleTitle', 'Senior Backend Dev');
    await submit();
    const req = backend.expectOne('/api/v1/applications/5');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toMatchObject({
      roleTitle: 'Senior Backend Dev',
      company: 'Acme',
      salaryMin: 5000,
    });
    req.flush({ data: existing });
    expect(navigate).toHaveBeenCalledWith(['/applications', 5]);
  });

  it('shows the API error and lets the user try again', async () => {
    const { fixture, el, type, submit } = await setup();
    type('company', 'Globex');
    type('roleTitle', 'Dev');
    await submit();
    backend
      .expectOne('/api/v1/applications')
      .flush(
        { error: { code: 'BAD_REQUEST', message: 'salaryMin must be ≤ salaryMax' } },
        { status: 400, statusText: 'Bad Request' },
      );
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'salaryMin must be ≤ salaryMax',
    );
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });
});
