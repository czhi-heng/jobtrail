import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { Pipeline, UpcomingRound } from '../models';

@Injectable({ providedIn: 'root' })
export class InsightsApi {
  private readonly http = inject(HttpClient);

  pipeline(): Observable<Pipeline> {
    return this.http.get<{ data: Pipeline }>('/api/v1/insights/pipeline').pipe(map((r) => r.data));
  }

  upcoming(days = 7): Observable<UpcomingRound[]> {
    const params = new HttpParams().set('days', days);
    return this.http
      .get<{ data: UpcomingRound[] }>('/api/v1/insights/upcoming', { params })
      .pipe(map((r) => r.data));
  }
}
