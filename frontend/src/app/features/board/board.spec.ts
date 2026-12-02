import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Application, ApplicationStatus } from '../../core/models';
import { Board } from './board';

const app = (id: number, company: string, status: ApplicationStatus, position: number) =>
  ({
    id,
    company,
    roleTitle: 'Dev',
    status,
    position,
    jobUrl: null,
    location: null,
    salaryMin: null,
    salaryMax: null,
    appliedAt: null,
    createdAt: '',
    updatedAt: '',
  }) satisfies Application;

/** What CDK hands to (cdkDropListDropped); only the fields Board.drop reads. */
const dropEvent = (
  from: ApplicationStatus,
  to: ApplicationStatus,
  previousIndex: number,
  currentIndex: number,
) =>
  ({
    previousContainer: { data: from },
    container: { data: to },
    previousIndex,
    currentIndex,
  }) as unknown as CdkDragDrop<ApplicationStatus>;

describe('Board', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function setup() {
    const fixture = TestBed.createComponent(Board);
    fixture.detectChanges();
    backend
      .expectOne((r) => r.url === '/api/v1/applications')
      .flush({
        data: [
          app(1, 'Acme', 'applied', 0),
          app(2, 'Globex', 'applied', 1),
          app(3, 'Initech', 'interview', 0),
        ],
        meta: { page: 1, limit: 200, total: 3, totalPages: 1 },
      });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    /** Company names per column, read from the DOM. */
    const column = (label: string) => {
      const section = [...el.querySelectorAll('section')].find(
        (s) => s.querySelector('h2')?.textContent?.trim() === label,
      )!;
      return [...section.querySelectorAll('a p:first-child')].map((p) => p.textContent?.trim());
    };
    const drop = (e: CdkDragDrop<ApplicationStatus>) =>
      (
        fixture.componentInstance as unknown as { drop(e: CdkDragDrop<ApplicationStatus>): void }
      ).drop(e);
    return { fixture, el, column, drop };
  }

  it('groups applications into status columns in position order', async () => {
    const { column } = await setup();
    expect(column('Applied')).toEqual(['Acme', 'Globex']);
    expect(column('Interview')).toEqual(['Initech']);
    expect(column('Offer')).toEqual([]);
  });

  it('moves a card immediately and then saves the move', async () => {
    const { fixture, column, drop } = await setup();
    drop(dropEvent('applied', 'interview', 1, 0));
    await fixture.whenStable();
    expect(column('Applied')).toEqual(['Acme']);
    expect(column('Interview')).toEqual(['Globex', 'Initech']);

    const req = backend.expectOne('/api/v1/applications/2/move');
    expect(req.request.body).toEqual({ status: 'interview', position: 0 });
    req.flush({ data: app(2, 'Globex', 'interview', 0) });
    await fixture.whenStable();
    expect(column('Interview')).toEqual(['Globex', 'Initech']);
  });

  it('puts the card back and explains when saving fails', async () => {
    const { fixture, el, column, drop } = await setup();
    drop(dropEvent('applied', 'applied', 0, 1));
    await fixture.whenStable();
    expect(column('Applied')).toEqual(['Globex', 'Acme']);

    backend
      .expectOne('/api/v1/applications/1/move')
      .flush(
        { error: { code: 'X', message: 'Server down' } },
        { status: 500, statusText: 'Error' },
      );
    await fixture.whenStable();
    expect(column('Applied')).toEqual(['Acme', 'Globex']);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Couldn\'t move "Acme": Server down',
    );
  });

  it('moves a card with the keyboard-friendly "Move to…" menu', async () => {
    const { fixture, el, column } = await setup();
    const trigger = el.querySelector<HTMLButtonElement>(
      '[aria-label="Move Acme to another stage"]',
    )!;
    trigger.click();
    await fixture.whenStable();

    // CDK renders the menu in an overlay on <body>, listing every stage except the current one.
    const items = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    expect(items.map((i) => i.textContent?.trim())).toEqual([
      'Wishlist',
      'Assessment',
      'Interview',
      'Offer',
      'Rejected',
    ]);
    items.find((i) => i.textContent?.trim() === 'Offer')!.click();
    await fixture.whenStable();

    expect(column('Applied')).toEqual(['Globex']);
    expect(column('Offer')).toEqual(['Acme']);
    expect(el.querySelector('[aria-live="polite"]')?.textContent).toContain('Moved Acme to Offer');
    expect(document.activeElement).toBe(
      el.querySelector('[aria-label="Move Acme to another stage"]'),
    );

    const req = backend.expectOne('/api/v1/applications/1/move');
    expect(req.request.body).toEqual({ status: 'offer', position: 0 });
    req.flush({ data: app(1, 'Acme', 'offer', 0) });
  });

  it('ignores a drop back onto the same place', async () => {
    const { drop } = await setup();
    drop(dropEvent('applied', 'applied', 1, 1));
    backend.expectNone('/api/v1/applications/2/move');
  });
});
