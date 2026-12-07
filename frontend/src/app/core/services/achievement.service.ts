import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AchievementsOverview } from '../models/achievement.model';
import { ApiResponse } from '../models/api-response.model';

@Injectable({ providedIn: 'root' })
export class AchievementService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/achievements`;

  getOverview(): Observable<AchievementsOverview> {
    return this.http
      .get<ApiResponse<AchievementsOverview>>(this.baseUrl)
      .pipe(map((res) => res.data));
  }
}
