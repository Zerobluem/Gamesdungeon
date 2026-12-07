import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import {
  BacklogAnalytics,
  GenreAnalytics,
  PlatformAnalytics,
  PlaytimeAnalytics,
  ValuationAnalytics,
} from '../../core/models/analytics.model';
import { AnalyticsService } from '../../core/services/analytics.service';
import { AuthService } from '../../core/services/auth.service';
import { ChartCanvasComponent } from '../../shared/components/chart-canvas/chart-canvas.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { CurrencyEstimatePipe } from '../../shared/pipes/currency-estimate.pipe';
import { PlaytimePipe } from '../../shared/pipes/playtime.pipe';

@Component({
  selector: 'gv-analytics',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    ChartCanvasComponent,
    StatCardComponent,
    CurrencyEstimatePipe,
    PlaytimePipe,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Collection Analytics & Valuation</h1>
        <p>Real-time metrics computed directly from your MySQL/SQL collection records.</p>
      </div>
      <div class="currency-picker">
        <label class="gv-label" style="margin:0;">Valuation Currency</label>
        <select class="gv-select" [(ngModel)]="selectedCurrency" (ngModelChange)="reloadValuation()">
          <option value="USD">USD</option>
          <option value="EUR">EUR</option>
          <option value="GBP">GBP</option>
          <option value="CAD">CAD</option>
          <option value="JPY">JPY</option>
          <option value="TND">TND (Check ECB)</option>
        </select>
      </div>
    </div>

    @if (loading()) {
      <div class="gv-card">Computing analytics...</div>
    } @else {
      @if (error()) {
        <div class="alert-banner alert-error">{{ error() }}</div>
      }
      @if (valuation(); as val) {
        @if (val.conversion.unavailableReason) {
          <div class="alert-banner alert-warning">{{ val.conversion.unavailableReason }}</div>
        }
        <div class="alert-banner alert-info">
          <span>
            <strong>Estimated Valuation Notice:</strong> {{ val.disclaimer }}
            Source: {{ val.conversion.conversionSource }}
          </span>
        </div>

        <div class="kpi-grid">
          <gv-stat-card
            label="Current Market Value (Est.)"
            [value]="val.estimatedCurrentMarketValue | currencyEstimate: val.conversion.effectiveCurrency"
            [subtitle]="val.pricedGamesCount + ' of ' + val.totalUniqueGames + ' games priced'"
            icon="sell"
            accent="green"
          />
          <gv-stat-card
            label="Standard Retail Value (Est.)"
            [value]="val.estimatedRetailValue | currencyEstimate: val.conversion.effectiveCurrency"
            [subtitle]="'Avg discount: ' + val.averageDiscountPercentage + '%'"
            icon="storefront"
            accent="cyan"
          />
          <gv-stat-card
            label="Recorded Actual Spending"
            [value]="val.recordedActualSpending !== null ? (val.recordedActualSpending | currencyEstimate: val.conversion.effectiveCurrency) : 'Not Recorded'"
            [subtitle]="val.recordedPurchasesCount + ' games with entered purchase price'"
            icon="receipt_long"
            accent="violet"
          />
          <gv-stat-card
            label="Unplayed Collection Value"
            [value]="val.unplayedCollectionValue | currencyEstimate: val.conversion.effectiveCurrency"
            [subtitle]="'Duplicate value: ' + (val.duplicateCollectionValue | currencyEstimate: val.conversion.effectiveCurrency)"
            icon="hourglass_empty"
            accent="amber"
          />
        </div>
      }

      <div class="charts-grid">
        @if (platforms(); as plat) {
          <section class="gv-card">
            <h2>Games by Platform</h2>
            <gv-chart-canvas
              type="doughnut"
              [labels]="platformLabels(plat)"
              [data]="platformCounts(plat)"
              [colors]="['#06B6D4', '#8B5CF6']"
              [height]="260"
            />
          </section>
        }

        @if (genres(); as g) {
          <section class="gv-card">
            <h2>Top Genres</h2>
            <gv-chart-canvas
              type="bar"
              [labels]="genreLabels(g)"
              [data]="genreCounts(g)"
              datasetLabel="Games"
              [horizontal]="true"
              [height]="260"
            />
          </section>
        }

        @if (playtime(); as pt) {
          <section class="gv-card">
            <h2>Top 5 Most Played Games (Hours)</h2>
            <gv-chart-canvas
              type="bar"
              [labels]="topGameLabels(pt)"
              [data]="topGameHours(pt)"
              datasetLabel="Hours Played"
              [colors]="['#8B5CF6', '#7C3AED', '#06B6D4', '#0891B2', '#22C55E']"
              [height]="260"
            />
          </section>
        }

        @if (backlog(); as bl) {
          <section class="gv-card">
            <h2>Backlog Breakdown</h2>
            <gv-chart-canvas
              type="pie"
              [labels]="['Never Played', '< 1 hr', '1–5 hrs', '5+ hrs', 'Unknown']"
              [data]="[
                bl.neverPlayedCount,
                bl.underOneHourCount,
                bl.underFiveHoursCount,
                bl.playedFivePlusHoursCount,
                bl.unknownPlaytimeCount
              ]"
              [colors]="['#EF4444', '#F59E0B', '#06B6D4', '#22C55E', '#64748B']"
              [height]="260"
            />
          </section>
        }
      </div>

      @if (backlog(); as bl) {
        @if (bl.oldestUnplayedGames.length > 0) {
          <section class="gv-card" style="margin-top: 18px;">
            <h2>Oldest Unplayed Backlog Titles</h2>
            <div class="backlog-list">
              @for (item of bl.oldestUnplayedGames; track item.gameId) {
                <a [routerLink]="['/library', item.gameId]" class="backlog-row">
                  <span>{{ item.title }}</span>
                  <span class="muted">{{ item.releaseDate || 'Release date unknown' }}</span>
                </a>
              }
            </div>
          </section>
        }
      }

      @if (playtime(); as pt) {
        <section class="gv-card" style="margin-top: 18px;">
          <h2>Playtime Highlights</h2>
          <div class="highlights-row">
            <div><span class="muted">Total Recorded:</span> <strong>{{ pt.totalMinutes | playtime }}</strong></div>
            <div><span class="muted">Avg per Game:</span> <strong>{{ pt.averageMinutesPerGame | playtime }}</strong></div>
            <div><span class="muted">Avg per Played Game:</span> <strong>{{ pt.averageMinutesPerPlayedGame | playtime }}</strong></div>
            <div><span class="muted">Zero Playtime Games:</span> <strong>{{ pt.zeroPlaytimeCount }}</strong></div>
          </div>
        </section>
      }
    }
  `,
  styles: [
    `
      .currency-picker {
        display: flex;
        align-items: center;
        gap: 10px;
        select {
          width: 160px;
        }
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
        gap: 16px;
        margin-bottom: 20px;
      }
      .charts-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
        gap: 18px;
        h2 {
          margin: 0 0 14px;
          font-size: 1.05rem;
        }
      }
      .backlog-list {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 10px;
        margin-top: 12px;
      }
      .backlog-row {
        display: flex;
        justify-content: space-between;
        padding: 10px 12px;
        background: rgba(9, 11, 16, 0.55);
        border: 1px solid #222a36;
        border-radius: 8px;
        font-size: 0.86rem;
        &:hover {
          border-color: rgba(139, 92, 246, 0.4);
        }
      }
      .highlights-row {
        display: flex;
        flex-wrap: wrap;
        gap: 24px;
        margin-top: 10px;
      }
      .muted {
        color: #94a3b8;
      }
      @media (max-width: 600px) {
        .charts-grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class AnalyticsComponent implements OnInit {
  private readonly analytics = inject(AnalyticsService);
  private readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly error = signal('');
  readonly playtime = signal<PlaytimeAnalytics | null>(null);
  readonly genres = signal<GenreAnalytics | null>(null);
  readonly platforms = signal<PlatformAnalytics | null>(null);
  readonly backlog = signal<BacklogAnalytics | null>(null);
  readonly valuation = signal<ValuationAnalytics | null>(null);

  selectedCurrency = this.auth.currentUser()?.preferredCurrency || 'USD';

  ngOnInit(): void {
    forkJoin({
      playtime: this.analytics.getPlaytime(),
      genres: this.analytics.getGenres(),
      platforms: this.analytics.getPlatforms(),
      backlog: this.analytics.getBacklog(),
      valuation: this.analytics.getValue(this.selectedCurrency),
    }).subscribe({
      next: (res) => {
        this.playtime.set(res.playtime);
        this.genres.set(res.genres);
        this.platforms.set(res.platforms);
        this.backlog.set(res.backlog);
        this.valuation.set(res.valuation);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to compute analytics.');
        this.loading.set(false);
      },
    });
  }

  reloadValuation(): void {
    this.analytics.getValue(this.selectedCurrency).subscribe({
      next: (val) => this.valuation.set(val),
      error: (err) => this.error.set(err?.error?.message || 'Failed to load the valuation.'),
    });
  }

  platformLabels(p: PlatformAnalytics): string[] {
    return p.platforms.map((x) => x.name);
  }
  platformCounts(p: PlatformAnalytics): number[] {
    return p.platforms.map((x) => x.gameCount);
  }
  genreLabels(g: GenreAnalytics): string[] {
    return g.genres.slice(0, 8).map((x) => x.genre);
  }
  genreCounts(g: GenreAnalytics): number[] {
    return g.genres.slice(0, 8).map((x) => x.gameCount);
  }
  topGameLabels(pt: PlaytimeAnalytics): string[] {
    return pt.topFiveGames.map((x) => x.title);
  }
  topGameHours(pt: PlaytimeAnalytics): number[] {
    return pt.topFiveGames.map((x) => Number((x.playtimeMinutes / 60).toFixed(1)));
  }
}
