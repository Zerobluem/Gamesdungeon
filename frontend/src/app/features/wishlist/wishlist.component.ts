import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { WishlistResponse } from '../../core/models/wishlist.model';
import { WishlistService } from '../../core/services/wishlist.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { CurrencyEstimatePipe } from '../../shared/pipes/currency-estimate.pipe';

@Component({
  selector: 'gv-wishlist',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    MatIconModule,
    StatCardComponent,
    EmptyStateComponent,
    CurrencyEstimatePipe,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Wishlist & Deal Tracker</h1>
        <p>Track target prices against cached CheapShark storefront deals.</p>
      </div>
    </div>

    <div class="add-bar gv-card">
      <input
        type="text"
        class="gv-input"
        placeholder="Game title to add (e.g. Hades II)"
        [(ngModel)]="newTitle"
      />
      <input
        type="number"
        class="gv-input"
        placeholder="Target price (USD)"
        [(ngModel)]="newTargetPrice"
        min="0"
        step="0.01"
      />
      <button type="button" class="gv-btn gv-btn-primary" (click)="addItem()" [disabled]="!newTitle.trim()">
        <mat-icon>add</mat-icon> Add to Wishlist
      </button>
    </div>

    @if (loading()) {
      <div class="gv-card">Loading wishlist...</div>
    } @else {
      @if (data(); as w) {
      <div class="kpi-grid">
        <gv-stat-card
          label="Tracked Titles"
          [value]="w.summary.totalCount"
          icon="bookmark"
          accent="violet"
        />
        <gv-stat-card
          label="Deals Meeting Target"
          [value]="w.summary.dealsMatchedCount"
          icon="local_offer"
          accent="green"
        />
        <gv-stat-card
          label="Est. Wishlist Value"
          [value]="w.summary.totalEstimatedCurrentValue | currencyEstimate: w.summary.currency"
          subtitle="Estimated from available deals"
          icon="payments"
          accent="cyan"
        />
      </div>

      @if (w.items.length === 0) {
        <gv-empty-state
          icon="bookmark_border"
          title="Your wishlist is empty"
          description="Add upcoming or wanted games above to monitor current storefront prices and target-price alerts."
        />
      } @else {
        <div class="wish-grid">
          @for (item of w.items; track item.id) {
            <div class="gv-card wish-card">
              <div class="wish-top">
                <a [routerLink]="['/library', item.gameId]" class="wish-title">{{ item.title }}</a>
                @if (item.priceStatus === 'target_met') {
                  <span class="gv-badge gv-badge-success">Target Met!</span>
                } @else if (item.priceStatus === 'on_sale') {
                  <span class="gv-badge gv-badge-cyan">On Sale</span>
                } @else if (item.priceStatus === 'tracking') {
                  <span class="gv-badge gv-badge-neutral">Tracking</span>
                } @else {
                  <span class="gv-badge gv-badge-neutral">No Price Cached</span>
                }
              </div>

              <div class="wish-prices">
                <div>
                  <span class="muted">Target:</span>
                  <strong>{{ item.targetPrice !== null ? (item.targetPrice | currencyEstimate: item.currency) : 'Any' }}</strong>
                </div>
                <div>
                  <span class="muted">Best Price:</span>
                  @if (item.currentBestPrice; as bp) {
                    <strong>{{ bp.currentPrice | currencyEstimate: 'USD' }}</strong>
                    @if (bp.discountPercentage > 0) {
                      <span class="gv-badge gv-badge-green" style="margin-left: 6px;">-{{ bp.discountPercentage }}%</span>
                    }
                  } @else {
                    <span>—</span>
                  }
                </div>
              </div>

              <div class="wish-actions">
                <input
                  type="number"
                  class="gv-input"
                  style="max-width: 120px;"
                  [ngModel]="item.targetPrice"
                  (ngModelChange)="updateTarget(item.gameId, $event)"
                  placeholder="Target $"
                />
                <button type="button" class="gv-btn gv-btn-danger" (click)="remove(item.gameId)">
                  Remove
                </button>
              </div>
            </div>
          }
        </div>
      }
      }
    }
  `,
  styles: [
    `
      .add-bar {
        display: grid;
        grid-template-columns: 2fr 1fr auto;
        gap: 10px;
        margin-bottom: 20px;
        padding: 14px;
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 16px;
        margin-bottom: 20px;
      }
      .wish-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
        gap: 16px;
      }
      .wish-card {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .wish-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
      }
      .wish-title {
        font-weight: 700;
        font-size: 1rem;
      }
      .wish-prices {
        display: flex;
        justify-content: space-between;
        font-size: 0.86rem;
      }
      .wish-actions {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        margin-top: auto;
      }
      .muted {
        color: #94a3b8;
        margin-right: 4px;
      }
      @media (max-width: 720px) {
        .add-bar {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class WishlistComponent implements OnInit {
  private readonly wishlistService = inject(WishlistService);

  readonly loading = signal(true);
  readonly data = signal<WishlistResponse | null>(null);
  newTitle = '';
  newTargetPrice: number | null = null;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.wishlistService.getWishlist().subscribe({
      next: (res) => {
        this.data.set(res);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  addItem(): void {
    if (!this.newTitle.trim()) return;
    this.wishlistService
      .addToWishlist({
        title: this.newTitle.trim(),
        targetPrice: this.newTargetPrice !== null ? Number(this.newTargetPrice) : null,
        currency: 'USD',
      })
      .subscribe({
        next: () => {
          this.newTitle = '';
          this.newTargetPrice = null;
          this.load();
        },
      });
  }

  updateTarget(gameId: string, price: number | null): void {
    this.wishlistService
      .updateWishlistItem(gameId, {
        targetPrice: price !== null && !Number.isNaN(Number(price)) ? Number(price) : null,
      })
      .subscribe({
        next: () => this.load(),
      });
  }

  remove(gameId: string): void {
    this.wishlistService.removeFromWishlist(gameId).subscribe({
      next: () => this.load(),
    });
  }
}
