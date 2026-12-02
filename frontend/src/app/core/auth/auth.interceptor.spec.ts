import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;

  const user = { id: 1, email: 'a@b.dev', name: 'A', createdAt: '' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => backend.verify());

  function login(token: string) {
    auth.login('a@b.dev', 'pw').subscribe();
    backend.expectOne('/api/v1/auth/login').flush({ user, accessToken: token });
  }

  it('attaches the bearer token to API requests', () => {
    login('token-1');
    http.get('/api/v1/applications').subscribe();
    const req = backend.expectOne('/api/v1/applications');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
    req.flush({});
  });

  it('does not attach the token to non-API requests', () => {
    login('token-1');
    http.get('/assets/config.json').subscribe();
    const req = backend.expectOne('/assets/config.json');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('refreshes once on 401 and retries with the new token', () => {
    login('expired');
    let result: unknown;
    http.get('/api/v1/applications').subscribe((r) => (result = r));

    backend
      .expectOne('/api/v1/applications')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne('/api/v1/auth/refresh').flush({ user, accessToken: 'fresh' });

    const retry = backend.expectOne('/api/v1/applications');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer fresh');
    retry.flush({ ok: true });
    expect(result).toEqual({ ok: true });
  });

  it('logs out and redirects to /login when the refresh fails', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    login('expired');
    http.get('/api/v1/applications').subscribe({ error: () => undefined });

    backend
      .expectOne('/api/v1/applications')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    backend
      .expectOne('/api/v1/auth/refresh')
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(auth.isLoggedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login'], expect.anything());
  });
});
