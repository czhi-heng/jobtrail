import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  Application,
  ApplicationDetail,
  ApplicationInput,
  ApplicationStatus,
  Page,
  SkillGap,
} from '../models';

const URL = '/api/v1/applications';

@Injectable({ providedIn: 'root' })
export class ApplicationsApi {
  private readonly http = inject(HttpClient);

  list(
    query: {
      status?: ApplicationStatus;
      q?: string;
      sort?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(query))
      if (v !== undefined && v !== '') params = params.set(k, String(v));
    return this.http.get<Page<Application>>(URL, { params });
  }

  get(id: number): Observable<ApplicationDetail> {
    return this.http.get<{ data: ApplicationDetail }>(`${URL}/${id}`).pipe(map((r) => r.data));
  }

  create(input: ApplicationInput): Observable<ApplicationDetail> {
    return this.http.post<{ data: ApplicationDetail }>(URL, input).pipe(map((r) => r.data));
  }

  update(id: number, input: ApplicationInput): Observable<ApplicationDetail> {
    return this.http
      .patch<{ data: ApplicationDetail }>(`${URL}/${id}`, input)
      .pipe(map((r) => r.data));
  }

  move(id: number, status: ApplicationStatus, position: number): Observable<Application> {
    return this.http
      .patch<{ data: Application }>(`${URL}/${id}/move`, { status, position })
      .pipe(map((r) => r.data));
  }

  skillGap(id: number): Observable<SkillGap> {
    return this.http.get<{ data: SkillGap }>(`${URL}/${id}/skill-gap`).pipe(map((r) => r.data));
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${URL}/${id}`);
  }
}
