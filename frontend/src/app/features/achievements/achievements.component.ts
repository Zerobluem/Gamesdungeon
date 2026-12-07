import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AchievementsOverview } from '../../core/models/achievement.model';
import { AchievementService } from '../../core/services/achievement.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';

@Component({
  selector: 'gv-achievements',
  standalone: true,
  imports: [RouterLink, StatCardComponent, EmptyStateComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>Achievements</h1>
        <p>Collection-wide achievement progress synced from your connected platforms.</p>
      </div>
    </div>

    @if (loading()) {
      <div class="gv-card">Loading achievements...</div>
    } @else if (error()) {
      <div class="alert-banner alert-error">{{ error() }}</div>
    } @else {
      @if (data(); as d) {
      <div class="kpi-grid">
        <gv-stat-card
          label="Achievements Unlocked"
          [value]="d.summary.unlockedAchievements + ' / ' + d.summary.totalAchievements"
          [subtitle]="d.summary.completionPercentage + '% overall completion'"
          icon="emoji_events"
          accent="amber"
        />
        <gv-stat-card
          label="Games Tracked"
          [value]="d.summary.gamesTracked"
          subtitle="Games with synced achievements"
          icon="sports_esports"
          accent="violet"
        />
        <gv-stat-card
          label="Perfect Games"
          [value]="d.summary.perfectGames"
          subtitle="100% of achievements unlocked"
          icon="workspace_premium"
          accent="green"
        />
      </div>

      @if (d.games.length === 0) {
        <gv-empty-state
          icon="emoji_events"
          title="No achievements synced yet"
          description="Connect Steam and run a library sync; achievements for your most played games are imported automatically."
          actionLabel="Go to Platforms"
          (action)="goToPlatforms()"
        />
      } @else {
        <div class="achievement-groups">
          @for (game of d.games; track game.gameId) {
            <section class="gv-card">
              <div class="group-head">
                <div class="group-title">
                  @if (game.coverImage) {
                    <img [src]="game.coverImage" [alt]="game.title" />
                  }
                  <a [routerLink]="['/library', game.gameId]">{{ game.title }}</a>
                </div>
                <div class="group-progress">
                  <span class="gv-badge" [class.gv-badge-success]="game.completionPercentage === 100" [class.gv-badge-cyan]="game.completionPercentage < 100">
                    {{ game.unlocked }} / {{ game.total }} ({{ game.completionPercentage }}%)
                  </span>
                </div>
              </div>

              <div class="achievement-list">
                @for (achievement of game.achievements; track achievement.id) {
                  <div class="achievement-item" [class.locked]="!achievement.unlocked">
                    <div class="achievement-name">
                      <span class="achievement-state">{{ achievement.unlocked ? '🏆' : '🔒' }}</span>
                      {{ achievement.name }}
                    </div>
                    <div class="achievement-desc">{{ achievement.description || 'Hidden achievement' }}</div>
                    <div class="achievement-meta">
                      @if (achievement.globalPercentage !== null) {
                        <span>{{ achievement.globalPercentage }}% of players</span>
                      }
                      @if (achievement.unlockedAt) {
                        <span>Unlocked {{ achievement.unlockedAt }}</span>
                      }
                    </div>
                  </div>
                }
              </div>
            </section>
          }
        </div>
      }
      }
    }
  `,
  styles: [
    `
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 16px;
        margin-bottom: 20px;
      }
      .achievement-groups {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .group-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        margin-bottom: 14px;
      }
      .group-title {
        display: flex;
        align-items: center;
        gap: 10px;
        font-weight: 700;
        img {
          width: 36px;
          height: 36px;
          border-radius: 8px;
          object-fit: cover;
        }
        a:hover {
          color: #a78bfa;
        }
      }
      .achievement-list {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 10px;
      }
      .achievement-item {
        padding: 12px;
        border-radius: 8px;
        border: 1px solid #252d3a;
        background: #11151d;
        &.locked {
          opacity: 0.6;
        }
      }
      .achievement-name {
        font-weight: 600;
        font-size: 0.88rem;
      }
      .achievement-desc {
        font-size: 0.78rem;
        color: #94a3b8;
        margin: 4px 0 8px;
      }
      .achievement-meta {
        display: flex;
        justify-content: space-between;
        font-size: 0.72rem;
        color: #64748b;
      }
    `,
  ],
})
export class AchievementsComponent implements OnInit {
  private readonly achievementService = inject(AchievementService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal('');
  readonly data = signal<AchievementsOverview | null>(null);

  ngOnInit(): void {
    this.achievementService.getOverview().subscribe({
      next: (overview) => {
        this.data.set(overview);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to load achievements.');
        this.loading.set(false);
      },
    });
  }

  noop(): void {}

  goToPlatforms(): void {
    void this.router.navigate(['/platforms']);
  }
}
