import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ExtractedSkill, Skill, SkillInsights } from '../models';

@Injectable({ providedIn: 'root' })
export class SkillsApi {
  private readonly http = inject(HttpClient);

  dictionary(): Observable<Skill[]> {
    return this.http.get<{ data: Skill[] }>('/api/v1/skills').pipe(map((r) => r.data));
  }

  extract(text: string): Observable<ExtractedSkill[]> {
    return this.http
      .post<{ data: ExtractedSkill[] }>('/api/v1/skills/extract', { text })
      .pipe(map((r) => r.data));
  }

  mine(): Observable<(Skill & { rating: number })[]> {
    return this.http
      .get<{ data: (Skill & { rating: number })[] }>('/api/v1/me/skills')
      .pipe(map((r) => r.data));
  }

  rate(ratings: { skillId: number; rating: number | null }[]) {
    return this.http
      .put<{ data: (Skill & { rating: number })[] }>('/api/v1/me/skills', { ratings })
      .pipe(map((r) => r.data));
  }

  insights(includeRejected = false): Observable<SkillInsights> {
    const params = new HttpParams().set('includeRejected', includeRejected);
    return this.http.get<SkillInsights>('/api/v1/insights/skills', { params });
  }
}
