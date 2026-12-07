import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GameDetailResponse } from '../../../core/models/game.model';
import { GameService } from '../../../core/services/game.service';
import { LibraryService } from '../../../core/services/library.service';
import { PricingService } from '../../../core/services/pricing.service';
import { WishlistService } from '../../../core/services/wishlist.service';
import { PlatformBadgeComponent } from '../../../shared/components/platform-badge/platform-badge.component';
import { CurrencyEstimatePipe } from '../../../shared/pipes/currency-estimate.pipe';
import { PlaytimePipe } from '../../../shared/pipes/playtime.pipe';

@Component({
  selector: 'gv-game-detail',
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    MatIconModule,
    DatePipe,
    PlatformBadgeComponent,
    PlaytimePipe,
    CurrencyEstimatePipe,
  ],
  template: `
    <div style="margin-bottom: 16px;">
      <a routerLink="/library" class="gv-btn gv-btn-ghost">
        <mat-icon>arrow_back</mat-icon> Back to Library
      </a>
    </div>

    @if (loading()) {
      <div class="gv-card">Loading game details...</div>
    } @else {
      @if (error()) {
        <div class="alert-banner alert-error">{{ error() }}</div>
      }
      @if (detail(); as d) {
      <div class="hero gv-card" [style.backgroundImage]="d.game.backgroundImage ? 'linear-gradient(to right, rgba(9,11,16,0.95), rgba(9,11,16,0.72)), url(' + d.game.backgroundImage + ')' : ''">
        <div class="hero-cover">
          @if (d.game.coverImage) {
            <img [src]="d.game.coverImage" [alt]="d.game.title" />
          } @else {
            <div class="cover-empty"><mat-icon>videogame_asset</mat-icon></div>
          }
        </div>
        <div class="hero-info">
          <div class="genres-row">
            @for (g of d.game.genres; track g) {
              <span class="gv-badge gv-badge-violet">{{ g }}</span>
            }
            @if (d.game.metacriticScore) {
              <span class="gv-badge gv-badge-success">Metacritic: {{ d.game.metacriticScore }}</span>
            }
          </div>
          <h1 class="font-display">{{ d.game.title }}</h1>
          <p class="meta-line">
            <span>Developer: <strong>{{ d.game.developer || 'Unknown' }}</strong></span> ·
            <span>Publisher: <strong>{{ d.game.publisher || 'Unknown' }}</strong></span> ·
            <span>Released: <strong>{{ d.game.releaseDate || 'Unknown' }}</strong></span>
          </p>
          <p class="desc">{{ d.game.description || 'No description available yet. You can manually edit metadata below.' }}</p>

          <div class="hero-actions">
            <button type="button" class="gv-btn gv-btn-secondary" (click)="addToWishlist()">
              <mat-icon>bookmark_add</mat-icon> Add to Wishlist
            </button>
            <button type="button" class="gv-btn gv-btn-ghost" (click)="editingMeta.set(!editingMeta())">
              <mat-icon>edit</mat-icon> Edit Metadata
            </button>
            <button type="button" class="gv-btn gv-btn-ghost" (click)="refreshPrices()">
              <mat-icon>sell</mat-icon> Refresh Prices
            </button>
          </div>
          @if (actionMsg()) {
            <div class="alert-banner alert-success" style="margin-top: 12px;">{{ actionMsg() }}</div>
          }
        </div>
      </div>

      @if (editingMeta()) {
        <div class="gv-card" style="margin-top: 18px;">
          <h3>Manual Metadata Override</h3>
          <div class="edit-grid">
            <div>
              <label class="gv-label">Title</label>
              <input class="gv-input" [(ngModel)]="metaEdit.title" />
            </div>
            <div>
              <label class="gv-label">Developer</label>
              <input class="gv-input" [(ngModel)]="metaEdit.developer" />
            </div>
            <div>
              <label class="gv-label">Publisher</label>
              <input class="gv-input" [(ngModel)]="metaEdit.publisher" />
            </div>
            <div>
              <label class="gv-label">Release Date (YYYY-MM-DD)</label>
              <input class="gv-input" [(ngModel)]="metaEdit.releaseDate" />
            </div>
          </div>
          <div style="margin-top: 12px;">
            <label class="gv-label">Description</label>
            <textarea class="gv-textarea" rows="3" [(ngModel)]="metaEdit.description"></textarea>
          </div>
          <div style="margin-top: 12px; display: flex; justify-content: flex-end; gap: 10px;">
            <button type="button" class="gv-btn gv-btn-ghost" (click)="editingMeta.set(false)">Cancel</button>
            <button type="button" class="gv-btn gv-btn-primary" (click)="saveMetadata()">Save Metadata</button>
          </div>
        </div>
      }

      <div class="detail-grid">
        <section class="gv-card">
          <h2>Platform Ownership</h2>
          @if (d.ownership.length === 0) {
            <p class="muted">Not currently in your owned library.</p>
          } @else {
            @for (own of d.ownership; track own.platformId) {
              <div class="own-row">
                <div>
                  <gv-platform-badge [slug]="own.platformSlug" />
                  <div class="own-meta">
                    Ownership: <strong>{{ own.ownershipType }}</strong> · Playtime: <strong>{{ own.playtimeMinutes | playtime }}</strong>
                  </div>
                </div>
                <button type="button" class="gv-btn gv-btn-danger" (click)="removeCopy(own.platformId)">
                  Remove
                </button>
              </div>
            }
          }
        </section>

        <section class="gv-card">
          <h2>Current Storefront Prices (CheapShark)</h2>
          @if (d.prices.length === 0) {
            <p class="muted">No cached pricing yet. Click "Refresh Prices" to query CheapShark.</p>
          } @else {
            @for (p of d.prices; track p.id) {
              <div class="own-row">
                <div>
                  <strong>{{ p.store }}</strong>
                  <div class="own-meta">Updated: {{ p.updated_at | date: 'short' }}</div>
                </div>
                <div style="text-align: right;">
                  <span class="gv-badge gv-badge-success">{{ p.current_price | currencyEstimate: p.currency }}</span>
                  @if (p.discount_percentage > 0) {
                    <span class="gv-badge gv-badge-cyan" style="margin-left: 6px;">-{{ p.discount_percentage }}%</span>
                  }
                </div>
              </div>
            }
          }
        </section>
      </div>

      @if (d.achievements.length > 0) {
        <section class="gv-card" style="margin-top: 18px;">
          <h2>Steam Achievements ({{ unlockedCount(d.achievements) }} / {{ d.achievements.length }})</h2>
          <div class="ach-grid">
            @for (a of d.achievements; track a.id) {
              <div class="ach-item" [class.locked]="!a.unlocked">
                <div class="ach-name">{{ a.name }}</div>
                <div class="ach-desc">{{ a.description || 'Hidden description' }}</div>
                <div class="ach-foot">
                  <span class="gv-badge" [class.gv-badge-success]="a.unlocked" [class.gv-badge-neutral]="!a.unlocked">
                    {{ a.unlocked ? 'Unlocked' : 'Locked' }}
                  </span>
                  @if (a.globalPercentage !== null) {
                    <span class="muted">{{ a.globalPercentage }}% global</span>
                  }
                </div>
              </div>
            }
          </div>
        </section>
      }
      }
    }
  `,
  styles: [
    `
      .hero {
        display: flex;
        gap: 24px;
        background-size: cover;
        background-position: center;
      }
      .hero-cover {
        width: 190px;
        flex-shrink: 0;
        border-radius: 10px;
        overflow: hidden;
        background: #0d1119;
        aspect-ratio: 3 / 4;
        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }
      .cover-empty {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #475569;
      }
      .hero-info {
        flex: 1;
        h1 {
          margin: 10px 0 8px;
          font-size: 1.9rem;
        }
      }
      .genres-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .meta-line {
        color: #94a3b8;
        font-size: 0.88rem;
        margin: 0 0 12px;
      }
      .desc {
        color: #cbd5e1;
        font-size: 0.92rem;
        line-height: 1.6;
        margin: 0 0 18px;
      }
      .hero-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .detail-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
        gap: 18px;
        margin-top: 18px;
      }
      .own-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px;
        border-radius: 8px;
        background: rgba(9, 11, 16, 0.5);
        border: 1px solid #222a36;
        margin-top: 10px;
      }
      .own-meta {
        font-size: 0.8rem;
        color: #94a3b8;
        margin-top: 4px;
      }
      .edit-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 12px;
      }
      .ach-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 12px;
        margin-top: 14px;
      }
      .ach-item {
        padding: 12px;
        border-radius: 8px;
        border: 1px solid #252d3a;
        background: #11151d;
        &.locked {
          opacity: 0.65;
        }
      }
      .ach-name {
        font-weight: 600;
        font-size: 0.88rem;
      }
      .ach-desc {
        font-size: 0.78rem;
        color: #94a3b8;
        margin: 4px 0 8px;
      }
      .ach-foot {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .muted {
        color: #64748b;
        font-size: 0.84rem;
      }
      @media (max-width: 700px) {
        .hero {
          flex-direction: column;
        }
        .hero-cover {
          width: 140px;
        }
      }
    `,
  ],
})
export class GameDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly gameService = inject(GameService);
  private readonly libraryService = inject(LibraryService);
  private readonly wishlistService = inject(WishlistService);
  private readonly pricingService = inject(PricingService);

  readonly loading = signal(true);
  readonly error = signal('');
  readonly detail = signal<GameDetailResponse | null>(null);
  readonly editingMeta = signal(false);
  readonly actionMsg = signal('');

  metaEdit = {
    title: '',
    developer: '',
    publisher: '',
    releaseDate: '',
    description: '',
  };

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id) this.loadGame(id);
    });
  }

  loadGame(id: string): void {
    this.loading.set(true);
    this.error.set('');
    this.gameService.getGameDetails(id).subscribe({
      next: (res) => {
        this.detail.set(res);
        this.metaEdit = {
          title: res.game.title,
          developer: res.game.developer || '',
          publisher: res.game.publisher || '',
          releaseDate: res.game.releaseDate || '',
          description: res.game.description || '',
        };
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to load this game.');
        this.loading.set(false);
      },
    });
  }

  unlockedCount(ach: GameDetailResponse['achievements']): number {
    return ach.filter((a) => a.unlocked).length;
  }

  addToWishlist(): void {
    const id = this.detail()?.game.id;
    if (!id) return;
    this.wishlistService.addToWishlist({ gameId: id }).subscribe({
      next: () => this.actionMsg.set('Added to your wishlist.'),
    });
  }

  refreshPrices(): void {
    const id = this.detail()?.game.id;
    if (!id) return;
    this.pricingService.getGamePrices(id, 'USD', true).subscribe({
      next: () => {
        this.actionMsg.set('Prices refreshed from CheapShark.');
        this.loadGame(id);
      },
    });
  }

  saveMetadata(): void {
    const id = this.detail()?.game.id;
    if (!id) return;
    this.gameService
      .updateGameMetadata(id, {
        title: this.metaEdit.title,
        developer: this.metaEdit.developer || null,
        publisher: this.metaEdit.publisher || null,
        releaseDate: this.metaEdit.releaseDate || null,
        description: this.metaEdit.description || null,
      })
      .subscribe({
        next: () => {
          this.editingMeta.set(false);
          this.actionMsg.set('Game metadata saved.');
          this.loadGame(id);
        },
      });
  }

  removeCopy(platformId: number): void {
    const id = this.detail()?.game.id;
    if (!id) return;
    this.libraryService.removeGamePlatform(id, platformId).subscribe({
      next: () => {
        if ((this.detail()?.ownership.length ?? 0) <= 1) {
          void this.router.navigate(['/library']);
        } else {
          this.loadGame(id);
        }
      },
    });
  }
}
