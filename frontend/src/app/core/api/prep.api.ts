import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { PrepItem } from '../models';

@Injectable({ providedIn: 'root' })
export class PrepApi {
  private readonly http = inject(HttpClient);

  list(applicationId: number): Observable<PrepItem[]> {
    return this.http
      .get<{ data: PrepItem[] }>(`/api/v1/applications/${applicationId}/prep-items`)
      .pipe(map((r) => r.data));
  }

  create(applicationId: number, text: string): Observable<PrepItem> {
    return this.http
      .post<{ data: PrepItem }>(`/api/v1/applications/${applicationId}/prep-items`, { text })
      .pipe(map((r) => r.data));
  }

  /** Adds one item per gap/unrated skill; returns how many were new and the full list. */
  fromGaps(applicationId: number): Observable<{ created: number; items: PrepItem[] }> {
    return this.http
      .post<{
        data: { created: number; items: PrepItem[] };
      }>(`/api/v1/applications/${applicationId}/prep-items/from-gaps`, {})
      .pipe(map((r) => r.data));
  }

  toggle(itemId: number): Observable<PrepItem> {
    return this.http
      .patch<{ data: PrepItem }>(`/api/v1/prep-items/${itemId}/toggle`, {})
      .pipe(map((r) => r.data));
  }

  delete(itemId: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/prep-items/${itemId}`);
  }
}
