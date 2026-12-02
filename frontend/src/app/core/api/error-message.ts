import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from '../models';

/** Turns any HTTP error into a short, human-readable message for the UI. */
export function errorMessage(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Cannot reach the server. Is the API running?';
    const body = err.error as ApiError | null;
    if (body?.error?.message) return body.error.message;
  }
  return fallback;
}
