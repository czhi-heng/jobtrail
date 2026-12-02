import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Round } from '../../core/models';
import { InterviewTimeline, sortRounds } from './interview-timeline';

const round = (over: Partial<Round>): Round => ({
  id: 1,
  applicationId: 7,
  roundType: 'technical',
  title: 'Technical interview',
  scheduledAt: null,
  durationMin: null,
  outcome: 'pending',
  notes: null,
  createdAt: '',
  updatedAt: '',
  ...over,
});

describe('InterviewTimeline', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function setup(rounds: Round[]) {
    const fixture = TestBed.createComponent(InterviewTimeline);
    fixture.componentRef.setInput('applicationId', 7);
    fixture.detectChanges();
    backend.expectOne('/api/v1/applications/7/rounds').flush({ data: rounds });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;
    return { fixture, el, button };
  }

  it('lists rounds with their outcome', async () => {
    const { el } = await setup([
      round({ id: 1, title: 'OA', roundType: 'online_assessment', outcome: 'passed' }),
      round({ id: 2, title: 'Panel', roundType: 'final' }),
    ]);
    const items = el.querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('OA');
    expect(items[0].textContent).toContain('Passed');
    expect(items[1].textContent).toContain('Not scheduled yet');
  });

  it('adds a round, sending a UTC timestamp and emitting it', async () => {
    const { fixture, el, button } = await setup([]);
    const emitted: Round[] = [];
    fixture.componentInstance.roundAdded.subscribe((r) => emitted.push(r));

    button('Add round').click();
    await fixture.whenStable();
    const scheduled = el.querySelector<HTMLInputElement>('#scheduledAt')!;
    scheduled.value = '2026-12-05T09:30';
    scheduled.dispatchEvent(new Event('input'));
    const type = el.querySelector<HTMLSelectElement>('#roundType')!;
    type.value = 'live_coding';
    type.dispatchEvent(new Event('change'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    const req = backend.expectOne('/api/v1/applications/7/rounds');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      roundType: 'live_coding',
      scheduledAt: new Date('2026-12-05T09:30').toISOString(),
      outcome: 'pending',
    });
    // No title typed → let the API use the type's label.
    expect(req.request.body.title).toBeUndefined();
    const saved = round({ id: 9, roundType: 'live_coding', title: 'Live coding' });
    req.flush({ data: saved });
    await fixture.whenStable();

    expect(emitted).toEqual([saved]);
    expect(el.querySelectorAll('li')).toHaveLength(1);
    expect(el.querySelector('form')).toBeNull();
  });

  it('restores a deleted round when the API call fails', async () => {
    const { fixture, el, button } = await setup([round({ id: 3, title: 'HR call' })]);
    button('Delete').click();
    await fixture.whenStable();
    expect(el.querySelectorAll('li')).toHaveLength(0);

    backend
      .expectOne('/api/v1/rounds/3')
      .flush({ error: { code: 'X', message: 'Nope' } }, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(el.querySelectorAll('li')).toHaveLength(1);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Nope');
  });
});

describe('sortRounds', () => {
  it('orders by date with unscheduled rounds last', () => {
    const sorted = sortRounds([
      round({ id: 1, scheduledAt: null }),
      round({ id: 2, scheduledAt: '2026-12-09T01:00:00Z' }),
      round({ id: 3, scheduledAt: '2026-12-01T01:00:00Z' }),
    ]);
    expect(sorted.map((r) => r.id)).toEqual([3, 2, 1]);
  });
});
