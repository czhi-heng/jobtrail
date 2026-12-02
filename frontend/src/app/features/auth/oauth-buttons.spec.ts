import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Login } from './login';
import { OauthButtons } from './oauth-buttons';

describe('OauthButtons', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function render(github: boolean) {
    const fixture = TestBed.createComponent(OauthButtons);
    fixture.detectChanges();
    backend.expectOne('/api/v1/auth/providers').flush({ data: { github } });
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('links to the API to start GitHub sign-in when it is configured', async () => {
    const link = (await render(true)).querySelector('a');
    expect(link?.getAttribute('href')).toBe('/api/v1/auth/github');
    expect(link?.textContent).toContain('Continue with GitHub');
  });

  it('shows nothing when GitHub is not configured', async () => {
    expect((await render(false)).querySelector('a')).toBeNull();
  });
});

describe('Login after a failed GitHub sign-in', () => {
  it('explains the error from the redirect', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({ oauthError: 'github_denied' }) },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/auth/providers')
      .flush({
        data: { github: true },
      });
    await fixture.whenStable();
    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('GitHub sign-in was cancelled.');
  });
});
