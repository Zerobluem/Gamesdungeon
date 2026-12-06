import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BacklogAnalytics, OverviewAnalytics } from '../../core/models/analytics.model';
import { AnalyticsService } from '../../core/services/analytics.service';
import { AuthService } from '../../core/services/auth.service';
import { ChartCanvasComponent } from '../../shared/components/chart-canvas/chart-canvas.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { CurrencyEstimatePipe } from '../../shared/pipes/currency-estimate.pipe';
import { PlaytimePipe } from '../../shared/pipes/playtime.pipe';

@Component({
  selector: 'gv-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    MatIconModule,
    DatePipe,
    StatCardComponent,
    EmptyStateComponent,
    ChartCanvasComponent,
    PlaytimePipe,
    CurrencyEstimatePipe,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Welcome back, {{ auth.currentUser()?.username }}</h1>
        <p>Live intelligence across your unified Steam and Epic Games Store library.</p>
      </div>
      <div class="header-actions">
        <a routerLink="/platforms" class="gv-btn gv-btn-secondary">
          <mat-icon>sync</mat-icon> Connect / Import
        </a>
        <a routerLink="/library" class="gv-btn gv-btn-primary">
          <mat-icon>grid_view</mat-icon> Browse Library
        </a>
      </div>
    </div>

    @if (loading()) {
      <div class="gv-card">Loading collection telemetry...</div>
    } @else if (error()) {
      <div class="alert-banner alert-error">{{ error() }}</div>
    } @else {
      @if (overview(); as ov) {
      @if (ov.totalUniqueGames === 0) {
        <gv-empty-state
          icon="library_add"
          title="Your GameVault is ready"
          description="Connect your Steam account via OpenID or import your Epic Games Store library (CSV/JSON or manual entry) to populate analytics, duplicate detection, and estimated valuation."
          actionLabel="Go to Platforms Hub"
          (action)="goToPlatforms()"
        />
      } @else {
        <div class="kpi-grid">
          <gv-stat-card
            label="Unique Games"
            [value]="ov.totalUniqueGames"
            [subtitle]="ov.totalOwnershipEntries + ' total platform copies'"
            icon="sports_esports"
            accent="violet"
          />
          <gv-stat-card
            label="Est. Collection Value"
            [value]="ov.estimatedCollectionValue | currencyEstimate: ov.currency"
            subtitle="Estimated from cached storefront prices"
            icon="payments"
            accent="green"
          />
          <gv-stat-card
            label="Total Playtime"
            [value]="ov.totalPlaytimeHours + ' hrs'"
            [subtitle]="ov.unplayedGamesCount + ' unplayed games'"
            icon="schedule"
            accent="cyan"
          />
          <gv-stat-card
            label="Cross-Platform Duplicates"
            [value]="ov.duplicateGamesCount"
            subtitle="Owned on both Steam & Epic"
            icon="content_copy"
            accent="amber"
          />
        </div>

        <div class="dash-grid">
          <section class="gv-card">
            <div class="section-head">
              <h2>Platform Distribution</h2>
              <span class="gv-badge gv-badge-neutral">Steam vs Epic</span>
            </div>
            <gv-chart-canvas
              type="doughnut"
              [labels]="['Steam', 'Epic Games Store']"
              [data]="[ov.steamGamesCount, ov.epicGamesCount]"
              [colors]="['#06B6D4', '#8B5CF6']"
              [height]="240"
            />
          </section>

          <section class="gv-card">
            <div class="section-head">
              <h2>Backlog Summary</h2>
              <a routerLink="/analytics" class="link-more">Full Analytics →</a>
            </div>
            @if (backlog(); as bl) {
              <gv-chart-canvas
                type="bar"
                [labels]="['Never Played', '< 1 hr', '1–5 hrs', '5+ hrs']"
                [data]="[
                  bl.neverPlayedCount,
                  bl.underOneHourCount,
                  bl.underFiveHoursCount,
                  bl.playedFivePlusHoursCount
                ]"
                [colors]="['#EF4444', '#F59E0B', '#06B6D4', '#22C55E']"
                datasetLabel="Games"
                [height]="240"
              />
            }
          </section>

          <section class="gv-card">
            <div class="section-head">
              <h2>Most Played Games</h2>
              <a routerLink="/library" class="link-more">View All →</a>
            </div>
            @if (ov.mostPlayed.length === 0) {
              <p class="muted">No playtime recorded yet.</p>
            } @else {
              <div class="game-list">
                @for (g of ov.mostPlayed; track g.gameId) {
                  <a [routerLink]="['/library', g.gameId]" class="game-row">
                    <div class="row-title">{{ g.title }}</div>
                    <span class="gv-badge gv-badge-cyan">{{ g.playtimeMinutes | playtime }}</span>
                  </a>
                }
              </div>
            }
          </section>

          <section class="gv-card">
            <div class="section-head">
              <h2>Recently Played & Sync Log</h2>
              <a routerLink="/platforms" class="link-more">Sync Status →</a>
            </div>
            @if (ov.recentlyPlayed.length > 0) {
              <div class="game-list" style="margin-bottom: 14px;">
                @for (g of ov.recentlyPlayed; track g.gameId) {
                  <a [routerLink]="['/library', g.gameId]" class="game-row">
                    <div class="row-title">{{ g.title }}</div>
                    <span class="gv-badge gv-badge-violet">{{ g.recentPlaytimeMinutes | playtime }} (2w)</span>
                  </a>
                }
              </div>
            }
            @if (ov.recentSyncs.length === 0) {
              <p class="muted">No sync events recorded yet.</p>
            } @else {
              <div class="sync-list">
                @for (s of ov.recentSyncs; track s.id) {
                  <div class="sync-row">
                    <span>{{ s.platform_name }}</span>
                    <span class="gv-badge" [class.gv-badge-success]="s.status === 'success'" [class.gv-badge-warning]="s.status === 'partial'" [class.gv-badge-danger]="s.status === 'failed'">
                      {{ s.status }} (+{{ s.games_imported }})
                    </span>
                    <span class="muted">{{ s.started_at | date: 'short' }}</span>
                  </div>
                }
              </div>
            }
          </section>
        </div>
      }
      }
    }
  `,
  styles: [
    `
      .header-actions {
        display: flex;
        gap: 10px;
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
        gap: 16px;
        margin-bottom: 22px;
      }
      .dash-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
        gap: 18px;
      }
      .section-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 16px;
        h2 {
          margin: 0;
          font-size: 1.05rem;
        }
      }
      .link-more {
        font-size: 0.82rem;
        color: #a78bfa;
        font-weight: 600;
      }
      .game-list,
      .sync-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .game-row,
      .sync-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 12px;
        border-radius: 8px;
        background: rgba(9, 11, 16, 0.55);
        border: 1px solid #222a36;
      }
      .game-row:hover {
        border-color: rgba(139, 92, 246, 0.45);
      }
      .row-title {
        font-weight: 600;
        font-size: 0.88rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .muted {
        color: #64748b;
        font-size: 0.82rem;
      }
      @media (max-width: 600px) {
        .dash-grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly analytics = inject(AnalyticsService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal('');
  readonly overview = signal<OverviewAnalytics | null>(null);
  readonly backlog = signal<BacklogAnalytics | null>(null);

  ngOnInit(): void {
    forkJoin({
      overview: this.analytics.getOverview(),
      backlog: this.analytics.getBacklog(),
    }).subscribe({
      next: ({ overview, backlog }) => {
        this.overview.set(overview);
        this.backlog.set(backlog);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to load dashboard data.');
        this.loading.set(false);
      },
    });
  }

  goToPlatforms(): void {
    void this.router.navigate(['/platforms']);
  }
}
