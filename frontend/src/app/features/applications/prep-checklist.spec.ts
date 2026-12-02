import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PrepItem } from '../../core/models';
import { PrepChecklist } from './prep-checklist';

const item = (over: Partial<PrepItem>): PrepItem => ({
  id: 1,
  applicationId: 7,
  roundId: null,
  skillId: null,
  text: 'Research the company',
  done: false,
  position: 0,
  createdAt: '',
  ...over,
});

describe('PrepChecklist', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function setup(items: PrepItem[]) {
    const fixture = TestBed.createComponent(PrepChecklist);
    fixture.componentRef.setInput('applicationId', 7);
    fixture.detectChanges();
    backend.expectOne('/api/v1/applications/7/prep-items').flush({ data: items });
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows progress for done items', async () => {
    const { el } = await setup([item({ id: 1, done: true }), item({ id: 2 }), item({ id: 3 })]);
    expect(el.textContent).toContain('1/3');
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('33');
  });

  it('ticks an item optimistically and rolls back if the API fails', async () => {
    const { fixture, el } = await setup([item({ id: 4 })]);
    const box = el.querySelector<HTMLInputElement>('#prep-4')!;
    box.click();
    await fixture.whenStable();
    expect(el.textContent).toContain('1/1');

    backend
      .expectOne('/api/v1/prep-items/4/toggle')
      .flush({ error: { code: 'X', message: 'Offline' } }, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(el.textContent).toContain('0/1');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Offline');
  });

  it('adds the skill gaps and reports how many were new', async () => {
    const { fixture, el } = await setup([]);
    fixture.componentInstance.addFromGaps();
    backend.expectOne('/api/v1/applications/7/prep-items/from-gaps').flush({
      data: {
        created: 2,
        items: [item({ id: 1, text: 'Revise Docker' }), item({ id: 2, text: 'Revise Kafka' })],
      },
    });
    await fixture.whenStable();
    expect(el.querySelectorAll('li')).toHaveLength(2);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Added 2 items');
  });
});
