import { HttpErrorResponse } from '@angular/common/http';
import { errorMessage } from './error-message';

describe('errorMessage', () => {
  it('uses the API error message when present', () => {
    const err = new HttpErrorResponse({
      status: 409,
      error: { error: { code: 'CONFLICT', message: 'Email taken' } },
    });
    expect(errorMessage(err)).toBe('Email taken');
  });

  it('explains network failures', () => {
    expect(errorMessage(new HttpErrorResponse({ status: 0 }))).toMatch(/Cannot reach the server/);
  });

  it('falls back for unknown errors', () => {
    expect(errorMessage(new Error('boom'), 'Fallback')).toBe('Fallback');
  });
});
