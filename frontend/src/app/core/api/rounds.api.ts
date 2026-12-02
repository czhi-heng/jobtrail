import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { Round, RoundInput } from '../models';

@Injectable({ providedIn: 'root' })
export class RoundsApi {
  private readonly http = inject(HttpClient);

  list(applicationId: number): Observable<Round[]> {
    return this.http
      .get<{ data: Round[] }>(`/api/v1/applications/${applicationId}/rounds`)
      .pipe(map((r) => r.data));
  }

  create(applicationId: number, input: RoundInput): Observable<Round> {
    return this.http
      .post<{ data: Round }>(`/api/v1/applications/${applicationId}/rounds`, input)
      .pipe(map((r) => r.data));
  }

  update(roundId: number, input: RoundInput): Observable<Round> {
    return this.http
      .patch<{ data: Round }>(`/api/v1/rounds/${roundId}`, input)
      .pipe(map((r) => r.data));
  }

  delete(roundId: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/rounds/${roundId}`);
  }
}
