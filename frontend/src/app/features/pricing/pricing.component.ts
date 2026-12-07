import { DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PricingDiagnostics } from '../../core/models/pricing.model';
import { PricingService } from '../../core/services/pricing.service';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { CurrencyEstimatePipe } from '../../shared/pipes/currency-estimate.pipe';

@Component({
  selector: 'gv-pricing-diagnostics',
  standalone: true,
  imports: [DatePipe, MatIconModule, StatCardComponent, CurrencyEstimatePipe],
  template: `
    <div class="page-header">
      <div>
        <h1>Pricing Diagnostics</h1>
        <p>
          Coverage, provider health and unmatched games for the background pricing engine
          (region {{ data()?.region || 'US' }}, min confidence
          {{ data()?.minConfidence ?? 0.8 }}). Refreshing automatically every 15 seconds.
        </p>
      </div>
      <button type="button" class="gv-btn gv-btn-primary" (click)="refreshAll()" [disabled]="refreshing()">
        <mat-icon>refresh</mat-icon>
        {{ refreshing() ? 'Queueing...' : 'Queue All Games' }}
      </button>
    </div>

    @if (message()) {
      <div class="alert-banner alert-info">{{ message() }}</div>
    }
    @if (error()) {
      <div class="alert-banner alert-error">{{ error() }}</div>
    }

    @if (loading()) {
      <div class="gv-card">Loading pricing diagnostics...</div>
    } @else {
      @if (data(); as d) {
      <div class="kpi-grid">
        <gv-stat-card
          label="Priced Games"
          [value]="d.coverage.pricedGames + ' / ' + d.coverage.totalGames"
          [subtitle]="d.coverage.coveragePercentage + '% coverage (confident USD prices)'"
          icon="sell"
          accent="green"
        />
        <gv-stat-card
          label="Queued / Processing"
          [value]="(d.coverage.pendingGames || 0) + (d.coverage.processingGames || 0)"
          [subtitle]="d.coverage.neverQueuedGames + ' games never queued'"
          icon="pending_actions"
          accent="cyan"
        />
        <gv-stat-card
          label="Needs Review"
          [value]="d.coverage.needsReviewGames"
          subtitle="Uncertain matches are never auto-accepted"
          icon="manage_search"
          accent="amber"
        />
        <gv-stat-card
          label="Failed Lookups"
          [value]="d.coverage.failedGames"
          subtitle="Retried with exponential backoff"
          icon="error_outline"
          accent="violet"
        />
      </div>

      <section class="gv-card">
        <h2>Provider Health</h2>
        <div class="provider-grid">
          @for (provider of d.providers; track provider.name) {
            @let health = healthFor(d, provider.name);
            <div class="provider-card">
              <div class="provider-head">
                <strong>{{ provider.name }}</strong>
                <span
                  class="gv-badge"
                  [class.gv-badge-success]="provider.configured && (health?.consecutiveFailures ?? 0) === 0"
                  [class.gv-badge-warning]="provider.configured && (health?.consecutiveFailures ?? 0) > 0"
                  [class.gv-badge-neutral]="!provider.configured"
                >
                  {{ !provider.configured ? 'not configured' : (health?.consecutiveFailures ?? 0) > 0 ? 'degraded' : 'healthy' }}
                </span>
              </div>
              <div class="provider-meta">
                <span>Successes: {{ health?.totalSuccesses ?? 0 }}</span>
                <span>Failures: {{ health?.totalFailures ?? 0 }}</span>
                <span>Last success: {{ health?.lastSuccessAt ? (health?.lastSuccessAt | date: 'short') : 'never' }}</span>
              </div>
              @if (health?.lastError) {
                <div class="provider-error">{{ health?.lastError }}</div>
              }
            </div>
          }
        </div>
      </section>

      <div class="two-col">
        <section class="gv-card">
          <h2>Queue Status</h2>
          @if (queueEntries(d).length === 0) {
            <p class="muted">No games queued yet.</p>
          } @else {
            <div class="pill-row">
              @for (entry of queueEntries(d); track entry[0]) {
                <span class="gv-badge gv-badge-neutral">{{ entry[0] }}: {{ entry[1] }}</span>
              }
            </div>
          }
        </section>

        <section class="gv-card">
          <h2>Price Rows by Status</h2>
          @if (d.priceRowsByStatus.length === 0) {
            <p class="muted">No price rows stored yet.</p>
          } @else {
            <div class="pill-row">
              @for (row of d.priceRowsByStatus; track row.status) {
                <span class="gv-badge" [class.gv-badge-success]="row.status === 'available'" [class.gv-badge-cyan]="row.status === 'free_to_play'" [class.gv-badge-warning]="row.status === 'pending' || row.status === 'unavailable'" [class.gv-badge-danger]="row.status === 'delisted'">
                  {{ row.status }}: {{ row.count }}
                </span>
              }
            </div>
          }
        </section>
      </div>

      <section class="gv-card">
        <h2>Unmatched / Needs Review ({{ d.unmatchedGames.length }})</h2>
        @if (d.unmatchedGames.length === 0) {
          <p class="muted">Nothing needs attention.</p>
        } @else {
          <div class="table-wrap">
            <table class="diag-table">
              <thead>
                <tr>
                  <th>Game</th>
                  <th>Status</th>
                  <th>Attempts</th>
                  <th>Last error</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                @for (item of d.unmatchedGames; track item.gameId) {
                  <tr>
                    <td>{{ item.title }}</td>
                    <td>
                      <span class="gv-badge" [class.gv-badge-warning]="item.status === 'needs_review'" [class.gv-badge-danger]="item.status === 'failed'">
                        {{ item.status }}
                      </span>
                    </td>
                    <td>{{ item.attempts }}</td>
                    <td class="muted small">{{ item.lastError || '—' }}</td>
                    <td class="muted small">{{ item.updatedAt | date: 'short' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <section class="gv-card">
        <h2>Recent Individual Prices</h2>
        @if (d.recentPrices.length === 0) {
          <p class="muted">No individual prices stored yet.</p>
        } @else {
          <div class="table-wrap">
            <table class="diag-table">
              <thead>
                <tr>
                  <th>Game</th>
                  <th>Store</th>
                  <th>Provider</th>
                  <th>Region</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th>Confidence</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                @for (price of d.recentPrices; track price.gameId + price.store + price.region) {
                  <tr>
                    <td>{{ price.title }}</td>
                    <td>{{ price.store }}</td>
                    <td><span class="gv-badge gv-badge-violet">{{ price.provider }}</span></td>
                    <td>{{ price.region }}</td>
                    <td>{{ price.currentPrice | currencyEstimate: price.currency }}</td>
                    <td>
                      <span class="gv-badge" [class.gv-badge-success]="price.status === 'available'" [class.gv-badge-cyan]="price.status === 'free_to_play'" [class.gv-badge-warning]="price.status !== 'available' && price.status !== 'free_to_play'">
                        {{ price.status }}
                      </span>
                    </td>
                    <td>{{ (price.confidence * 100).toFixed(0) }}% ({{ price.matchMethod }})</td>
                    <td class="muted small">{{ price.updatedAt | date: 'short' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
      }
    }
  `,
  styles: [
    `
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 16px;
        margin-bottom: 18px;
      }
      section.gv-card {
        margin-bottom: 18px;
        h2 {
          margin: 0 0 14px;
          font-size: 1.05rem;
        }
      }
      .provider-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        gap: 12px;
      }
      .provider-card {
        padding: 12px;
        border-radius: 10px;
        border: 1px solid #252d3a;
        background: rgba(9, 11, 16, 0.5);
      }
      .provider-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        text-transform: capitalize;
      }
      .provider-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        font-size: 0.76rem;
        color: #94a3b8;
        margin-top: 8px;
      }
      .provider-error {
        margin-top: 8px;
        font-size: 0.76rem;
        color: #fca5a5;
      }
      .two-col {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
        gap: 18px;
      }
      .pill-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .table-wrap {
        overflow-x: auto;
      }
      .diag-table {
        width: 100%;
        border-collapse: collapse;
        th,
        td {
          padding: 10px;
          text-align: left;
          border-bottom: 1px solid #222a36;
          font-size: 0.83rem;
          vertical-align: top;
        }
        th {
          color: #94a3b8;
        }
      }
      .muted {
        color: #94a3b8;
      }
      .small {
        font-size: 0.78rem;
      }
    `,
  ],
})
export class PricingComponent implements OnInit, OnDestroy {
  private readonly pricingService = inject(PricingService);
  private refreshTimer: ReturnType<typeof setInterval> | null = null;

  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly data = signal<PricingDiagnostics | null>(null);

  ngOnInit(): void {
    this.load();
    this.refreshTimer = setInterval(() => this.load(true), 15000);
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = null;
  }

  load(silent = false): void {
    if (!silent) this.loading.set(true);
    this.error.set('');
    this.pricingService.getDiagnostics().subscribe({
      next: (diagnostics) => {
        this.data.set(diagnostics);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to load pricing diagnostics.');
        this.loading.set(false);
      },
    });
  }

  refreshAll(): void {
    this.refreshing.set(true);
    this.message.set('');
    this.pricingService.refreshAll().subscribe({
      next: (res) => {
        this.refreshing.set(false);
        this.message.set(`Queued ${res.queued} game(s) for background enrichment.`);
        this.load();
      },
      error: (err) => {
        this.refreshing.set(false);
        this.error.set(err?.error?.message || 'Could not queue games.');
      },
    });
  }

  healthFor(d: PricingDiagnostics, provider: string) {
    return d.health.find((row) => row.provider === provider) ?? null;
  }

  queueEntries(d: PricingDiagnostics): Array<[string, number]> {
    return Object.entries(d.queue);
  }
}
