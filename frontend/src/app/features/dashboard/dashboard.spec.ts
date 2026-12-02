import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Pipeline, UpcomingRound } from '../../core/models';
import { Dashboard, formatDays } from './dashboard';
import { niceMax } from './weekly-chart';

const weeks = (counts: number[]) =>
  counts.map((applications, i) => ({
    weekStart: `2026-09-${String(7 + i).padStart(2, '0')}`,
    yearWeek: 202637 + i,
    applications,
  }));

const pipeline = (over: Partial<Pipeline> = {}): Pipeline => ({
  total: 5,
  byStatus: { wishlist: 1, applied: 1, assessment: 1, interview: 0, offer: 1, rejected: 1 },
  weekly: weeks([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 2, 1]),
  funnel: [
    { stage: 'applied', count: 4, pct: 100 },
    { stage: 'assessment', count: 3, pct: 75 },
    { stage: 'interview', count: 2, pct: 50 },
    { stage: 'offer', count: 1, pct: 25 },
  ],
  responseRate: 75,
  medianDaysToFirstRound: 4.5,
  firstRoundSample: 2,
  ...over,
});

const upcoming: UpcomingRound[] = [
  {
    id: 1,
    applicationId: 3,
    company: 'Acme',
    roleTitle: 'Backend Dev',
    applicationStatus: 'interview',
    roundType: 'live_coding',
    title: 'Live coding',
    scheduledAt: '2026-12-03T02:00:00Z',
    durationMin: 60,
    outcome: 'pending',
  },
];

describe('Dashboard', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function setup(p: Pipeline, rounds: UpcomingRound[]) {
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    backend.expectOne('/api/v1/insights/pipeline').flush({ data: p });
    backend.expectOne('/api/v1/insights/upcoming?days=7').flush({ data: rounds });
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the KPI tiles', async () => {
    const el = await setup(pipeline(), upcoming);
    const tiles = [...el.querySelectorAll('[aria-label="Key numbers"] .card')].map((t) =>
      [...t.querySelectorAll('p')].map((p) => p.textContent?.trim()).join(' | '),
    );
    expect(tiles).toEqual([
      'Applications | 5 | 3 active',
      'Response rate | 75% | heard back, rejections included',
      'Reached interview | 50% | 2 of 4 applied',
      'Days to first round | 4.5 | median of 2 applications',
    ]);
  });

  it('draws 12 weekly columns and the funnel meters', async () => {
    const el = await setup(pipeline(), upcoming);
    expect(el.querySelectorAll('app-weekly-chart [role="listitem"]')).toHaveLength(12);
    const meters = el.querySelectorAll('[role="meter"]');
    expect([...meters].map((m) => m.getAttribute('aria-valuenow'))).toEqual([
      '100',
      '75',
      '50',
      '25',
    ]);
  });

  it('lists upcoming rounds linking to their application', async () => {
    const el = await setup(pipeline(), upcoming);
    const link = el.querySelector<HTMLAnchorElement>('a[href="/applications/3"]');
    expect(link?.textContent).toContain('Acme · Backend Dev');
  });

  it('shows an empty state for a new account', async () => {
    const el = await setup(pipeline({ total: 0 }), []);
    expect(el.textContent).toContain('Nothing to show yet');
    expect(el.querySelector('app-weekly-chart')).toBeNull();
  });
});

describe('chart helpers', () => {
  it('rounds the axis up to a nice number', () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(3)).toBe(5);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(12)).toBe(20);
    expect(niceMax(50)).toBe(50);
  });

  it('formats median days', () => {
    expect(formatDays(4)).toBe('4');
    expect(formatDays(4.5)).toBe('4.5');
  });
});
