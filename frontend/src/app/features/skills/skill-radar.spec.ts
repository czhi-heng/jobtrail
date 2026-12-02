import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Skill } from '../../core/models';
import { SkillRadar } from './skill-radar';

const dictionary: Skill[] = [
  { id: 1, slug: 'angular', name: 'Angular', category: 'frontend' },
  { id: 2, slug: 'mariadb', name: 'MariaDB', category: 'database' },
];

describe('SkillRadar', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const insights = () =>
    backend
      .expectOne('/api/v1/insights/skills?includeRejected=false')
      .flush({ totalApplications: 0, focusNext: [], skills: [] });

  async function setup() {
    const fixture = TestBed.createComponent(SkillRadar);
    fixture.detectChanges();
    backend.expectOne('/api/v1/skills').flush({ data: dictionary });
    backend.expectOne('/api/v1/me/skills').flush({ data: [{ ...dictionary[0], rating: 2 }] });
    insights();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    /** The checked level (1–5) of a skill's rating control, or 0 when unrated. */
    const level = (name: string) => {
      const buttons = el.querySelectorAll(`[aria-label="Confidence in ${name}"] button`);
      return [...buttons].findIndex((b) => b.getAttribute('aria-checked') === 'true') + 1;
    };
    const click = async (name: string, n: number) => {
      const group = el.querySelector(`[aria-label="Confidence in ${name}"]`)!;
      group.querySelectorAll('button')[n - 1].click();
      await fixture.whenStable();
    };
    return { fixture, el, level, click };
  }

  it('shows my current ratings in the skill profile', async () => {
    const { level } = await setup();
    expect(level('Angular')).toBe(2);
    expect(level('MariaDB')).toBe(0);
  });

  it('saves a rating optimistically and refreshes the radar', async () => {
    const { level, click } = await setup();
    await click('MariaDB', 4);
    expect(level('MariaDB')).toBe(4);

    const req = backend.expectOne('/api/v1/me/skills');
    expect(req.request.body).toEqual({ ratings: [{ skillId: 2, rating: 4 }] });
    req.flush({ data: [] });
    insights();
  });

  it('rolls the rating back when saving fails', async () => {
    const { fixture, el, level, click } = await setup();
    await click('Angular', 5);
    expect(level('Angular')).toBe(5);

    backend
      .expectOne('/api/v1/me/skills')
      .flush({ error: { code: 'X', message: 'Try later' } }, { status: 503, statusText: 'Down' });
    await fixture.whenStable();
    expect(level('Angular')).toBe(2);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Try later');
  });
});
