import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { UnifiedLibraryItem } from '../../../core/models/library.model';
import { LibraryService } from '../../../core/services/library.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { PlatformBadgeComponent } from '../../../shared/components/platform-badge/platform-badge.component';
import { PlaytimePipe } from '../../../shared/pipes/playtime.pipe';

@Component({
  selector: 'gv-library-list',
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    MatIconModule,
    PlatformBadgeComponent,
    EmptyStateComponent,
    PlaytimePipe,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>My Unified Library</h1>
        <p>{{ total() }} unique games across Steam and Epic Games Store</p>
      </div>
      <div class="header-actions">
        <button class="gv-btn gv-btn-ghost" type="button" (click)="viewMode.set(viewMode() === 'grid' ? 'list' : 'grid')">
          <mat-icon>{{ viewMode() === 'grid' ? 'view_list' : 'grid_view' }}</mat-icon>
          {{ viewMode() === 'grid' ? 'List View' : 'Grid View' }}
        </button>
        <button class="gv-btn gv-btn-primary" type="button" (click)="showManualModal.set(true)">
          <mat-icon>add</mat-icon> Add Game Manually
        </button>
      </div>
    </div>

    <div class="filters-bar gv-card">
      <input
        type="text"
        class="gv-input"
        placeholder="Search title, developer, or genre..."
        [(ngModel)]="search"
        (ngModelChange)="onFilterChange()"
      />
      <select class="gv-select" [(ngModel)]="platform" (ngModelChange)="onFilterChange()">
        <option value="all">All Platforms</option>
        <option value="steam">Steam</option>
        <option value="epic">Epic Games Store</option>
      </select>
      <select class="gv-select" [(ngModel)]="genre" (ngModelChange)="onFilterChange()">
        <option value="">All Genres</option>
        @for (g of availableGenres(); track g) {
          <option [value]="g">{{ g }}</option>
        }
      </select>
      <select class="gv-select" [(ngModel)]="ownershipType" (ngModelChange)="onFilterChange()">
        <option value="all">All Ownership</option>
        <option value="purchased">Purchased</option>
        <option value="free_giveaway">Free Giveaway</option>
        <option value="free_to_play">Free-to-Play</option>
        <option value="subscription">Subscription</option>
        <option value="manual">Manual</option>
      </select>
      <select class="gv-select" [(ngModel)]="playedStatus" (ngModelChange)="onFilterChange()">
        <option value="all">Played & Unplayed</option>
        <option value="played">Played</option>
        <option value="unplayed">Unplayed</option>
      </select>
      <select class="gv-select" [(ngModel)]="sortBy" (ngModelChange)="onSortByChange()">
        <option value="title">Sort: Title</option>
        <option value="playtime">Sort: Playtime</option>
        <option value="recent">Sort: Recent</option>
        <option value="added">Sort: Recently Added</option>
      </select>
      <select class="gv-select" [(ngModel)]="sortDir" (ngModelChange)="onFilterChange()">
        <option value="asc">Ascending</option>
        <option value="desc">Descending</option>
      </select>
    </div>

    @if (loadError()) {
      <div class="alert-banner alert-error">{{ loadError() }}</div>
    }

    @if (loading()) {
      <div class="gv-card">Loading library...</div>
    } @else if (items().length === 0) {
      <gv-empty-state
        icon="sports_esports"
        title="No games match your filters"
        description="Connect Steam, import an Epic CSV/JSON file, or add a game manually to build your unified collection."
        actionLabel="Add Game Manually"
        (action)="showManualModal.set(true)"
      />
    } @else if (viewMode() === 'grid') {
      <div class="games-grid">
        @for (game of items(); track game.gameId) {
          <a [routerLink]="['/library', game.gameId]" class="game-card gv-card gv-card-interactive">
            <div class="cover-wrap">
              @if (game.coverImage) {
                <img [src]="game.coverImage" [alt]="game.title" loading="lazy" />
              } @else {
                <div class="cover-placeholder">
                  <mat-icon>videogame_asset</mat-icon>
                </div>
              }
              @if (game.isDuplicate) {
                <span class="dup-pill gv-badge gv-badge-warning">Duplicate</span>
              }
            </div>
            <div class="card-body">
              <h3 class="g-title">{{ game.title }}</h3>
              <div class="badges-row">
                @for (copy of game.copies; track copy.userGameId) {
                  <gv-platform-badge [slug]="copy.platformSlug" />
                }
              </div>
              <div class="meta-foot">
                <span>{{ game.totalPlaytimeMinutes | playtime }}</span>
                <span class="genre-txt">{{ game.genres[0] || game.copies[0].ownershipType }}</span>
              </div>
            </div>
          </a>
        }
      </div>
    } @else {
      <div class="gv-card list-table-wrap">
        <table class="list-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Platforms</th>
              <th>Genres</th>
              <th>Ownership</th>
              <th>Playtime</th>
            </tr>
          </thead>
          <tbody>
            @for (game of items(); track game.gameId) {
              <tr>
                <td>
                  <a [routerLink]="['/library', game.gameId]" class="row-link">{{ game.title }}</a>
                  @if (game.isDuplicate) {
                    <span class="gv-badge gv-badge-warning" style="margin-left: 8px;">Duplicate</span>
                  }
                </td>
                <td>
                  <div class="badges-row">
                    @for (copy of game.copies; track copy.userGameId) {
                      <gv-platform-badge [slug]="copy.platformSlug" />
                    }
                  </div>
                </td>
                <td class="muted">{{ game.genres.slice(0, 2).join(', ') || '—' }}</td>
                <td class="muted">{{ game.copies[0].ownershipType }}</td>
                <td>{{ game.totalPlaytimeMinutes | playtime }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    @if (total() > pageSize) {
      <div class="pagination">
        <button class="gv-btn gv-btn-ghost" type="button" [disabled]="page() <= 1" (click)="changePage(page() - 1)">
          Previous
        </button>
        <span class="muted">Page {{ page() }} of {{ totalPages() }}</span>
        <button class="gv-btn gv-btn-ghost" type="button" [disabled]="page() >= totalPages()" (click)="changePage(page() + 1)">
          Next
        </button>
      </div>
    }

    @if (showManualModal()) {
      <div class="modal-backdrop" (click)="showManualModal.set(false)">
        <div class="modal-card gv-card" (click)="$event.stopPropagation()">
          <div class="section-head">
            <h2>Add Game Manually</h2>
            <button class="gv-btn gv-btn-ghost" type="button" (click)="showManualModal.set(false)">✕</button>
          </div>

          @if (manualError()) {
            <div class="alert-banner alert-error">{{ manualError() }}</div>
          }

          <form [formGroup]="manualForm" (ngSubmit)="submitManual()" class="manual-form">
            <div>
              <label class="gv-label">Game Title *</label>
              <input type="text" class="gv-input" formControlName="title" placeholder="e.g. Alan Wake 2" />
            </div>
            <div class="two-col">
              <div>
                <label class="gv-label">Platform</label>
                <select class="gv-select" formControlName="platform">
                  <option value="epic">Epic Games Store</option>
                  <option value="steam">Steam</option>
                </select>
              </div>
              <div>
                <label class="gv-label">Ownership Type</label>
                <select class="gv-select" formControlName="ownershipType">
                  <option value="purchased">Purchased</option>
                  <option value="free_giveaway">Free Giveaway</option>
                  <option value="free_to_play">Free-to-Play</option>
                  <option value="subscription">Subscription</option>
                  <option value="manual">Manually Added</option>
                </select>
              </div>
            </div>
            <div class="two-col">
              <div>
                <label class="gv-label">Playtime (minutes, optional)</label>
                <input type="number" class="gv-input" formControlName="playtimeMinutes" min="0" placeholder="Leave blank if unknown" />
              </div>
              <div>
                <label class="gv-label">Purchase Price USD (optional)</label>
                <input type="number" step="0.01" class="gv-input" formControlName="purchasePrice" min="0" placeholder="e.g. 29.99" />
              </div>
            </div>
            <div>
              <label class="gv-label">Genres (comma-separated, optional)</label>
              <input type="text" class="gv-input" formControlName="genresText" placeholder="Action, RPG" />
            </div>
            <div class="modal-actions">
              <button type="button" class="gv-btn gv-btn-ghost" (click)="showManualModal.set(false)">Cancel</button>
              <button type="submit" class="gv-btn gv-btn-primary" [disabled]="manualForm.invalid || savingManual()">
                {{ savingManual() ? 'Saving...' : 'Add to Library' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .header-actions {
        display: flex;
        gap: 10px;
      }
      .filters-bar {
        display: grid;
        grid-template-columns: 1.6fr repeat(6, 1fr);
        gap: 10px;
        margin-bottom: 22px;
        padding: 14px;
      }
      .games-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
        gap: 18px;
      }
      .game-card {
        padding: 0;
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }
      .cover-wrap {
        position: relative;
        aspect-ratio: 16 / 10;
        background: #0d1119;
        overflow: hidden;
        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }
      .cover-placeholder {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #334155;
        mat-icon {
          font-size: 40px;
          width: 40px;
          height: 40px;
        }
      }
      .dup-pill {
        position: absolute;
        top: 10px;
        right: 10px;
      }
      .card-body {
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        flex: 1;
      }
      .g-title {
        margin: 0;
        font-size: 0.96rem;
        line-height: 1.3;
      }
      .badges-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .meta-foot {
        margin-top: auto;
        display: flex;
        justify-content: space-between;
        font-size: 0.78rem;
        color: #94a3b8;
      }
      .genre-txt {
        color: #64748b;
        text-transform: capitalize;
      }
      .list-table-wrap {
        overflow-x: auto;
        padding: 8px 16px;
      }
      .list-table {
        width: 100%;
        border-collapse: collapse;
        th,
        td {
          padding: 12px 10px;
          text-align: left;
          border-bottom: 1px solid #222a36;
          font-size: 0.875rem;
        }
        th {
          color: #94a3b8;
          font-weight: 600;
        }
      }
      .row-link {
        font-weight: 600;
        color: #f1f5f9;
        &:hover {
          color: #a78bfa;
        }
      }
      .pagination {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 16px;
        margin-top: 24px;
      }
      .modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.72);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        z-index: 80;
      }
      .modal-card {
        width: 100%;
        max-width: 500px;
      }
      .section-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
        h2 {
          margin: 0;
          font-size: 1.15rem;
        }
      }
      .manual-form {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .two-col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }
      .modal-actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        margin-top: 8px;
      }
      .muted {
        color: #64748b;
      }
      @media (max-width: 1024px) {
        .filters-bar {
          grid-template-columns: 1fr 1fr;
        }
      }
    `,
  ],
})
export class LibraryListComponent implements OnInit {
  private readonly libraryService = inject(LibraryService);
  private readonly fb = inject(FormBuilder);

  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly items = signal<UnifiedLibraryItem[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = 24;
  readonly availableGenres = signal<string[]>([]);
  readonly viewMode = signal<'grid' | 'list'>('grid');
  readonly showManualModal = signal(false);
  readonly savingManual = signal(false);
  readonly manualError = signal('');

  search = '';
  platform = 'all';
  genre = '';
  ownershipType = 'all';
  playedStatus = 'all';
  sortBy = 'title';
  sortDir: 'asc' | 'desc' = 'asc';

  readonly manualForm = this.fb.group({
    title: ['', [Validators.required]],
    platform: ['epic' as 'steam' | 'epic'],
    ownershipType: ['purchased'],
    playtimeMinutes: [null as number | null],
    purchasePrice: [null as number | null],
    genresText: [''],
  });

  ngOnInit(): void {
    this.loadLibrary();
  }

  totalPages(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  onFilterChange(): void {
    this.page.set(1);
    this.loadLibrary();
  }

  onSortByChange(): void {
    this.sortDir = this.sortBy === 'title' ? 'asc' : 'desc';
    this.onFilterChange();
  }

  changePage(nextPage: number): void {
    this.page.set(nextPage);
    this.loadLibrary();
  }

  loadLibrary(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.libraryService
      .getLibrary({
        search: this.search,
        platform: this.platform,
        genre: this.genre,
        ownershipType: this.ownershipType,
        playedStatus: this.playedStatus,
        sortBy: this.sortBy,
        sortDir: this.sortDir,
        page: this.page(),
        pageSize: this.pageSize,
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.total.set(res.total);
          this.availableGenres.set(res.availableGenres);
          this.loading.set(false);
        },
        error: (err) => {
          this.loadError.set(err?.error?.message || 'Failed to load your library.');
          this.loading.set(false);
        },
      });
  }

  submitManual(): void {
    if (this.manualForm.invalid || this.savingManual()) return;
    this.savingManual.set(true);
    this.manualError.set('');

    const raw = this.manualForm.getRawValue();
    const genres = (raw.genresText || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    this.libraryService
      .addManualGame({
        title: raw.title || '',
        platform: raw.platform || 'epic',
        ownershipType: raw.ownershipType || 'manual',
        playtimeMinutes:
          raw.playtimeMinutes !== null && raw.playtimeMinutes !== undefined
            ? Number(raw.playtimeMinutes)
            : null,
        purchasePrice:
          raw.purchasePrice !== null && raw.purchasePrice !== undefined
            ? Number(raw.purchasePrice)
            : null,
        purchaseCurrency: raw.purchasePrice !== null ? 'USD' : null,
        genres: genres.length > 0 ? genres : undefined,
      })
      .subscribe({
        next: () => {
          this.savingManual.set(false);
          this.showManualModal.set(false);
          this.manualForm.reset({ platform: 'epic', ownershipType: 'purchased' });
          this.loadLibrary();
        },
        error: (err) => {
          this.savingManual.set(false);
          this.manualError.set(err?.error?.message || 'Could not add game.');
        },
      });
  }
}
