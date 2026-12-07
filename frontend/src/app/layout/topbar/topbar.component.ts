import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { GameDto } from '../../core/models/game.model';
import { AuthService } from '../../core/services/auth.service';
import { GameService } from '../../core/services/game.service';
import { WishlistService } from '../../core/services/wishlist.service';

@Component({
  selector: 'gv-topbar',
  standalone: true,
  imports: [FormsModule, MatIconModule, RouterLink],
  template: `
    <header class="topbar">
      <div class="left">
        <button class="menu-btn" type="button" (click)="toggleMenu.emit()" aria-label="Toggle navigation">
          <mat-icon>menu</mat-icon>
        </button>

        <div class="search-box">
          <mat-icon class="search-icon">search</mat-icon>
          <input
            type="text"
            class="search-input"
            placeholder="Search your games or catalog..."
            [(ngModel)]="searchTerm"
            (ngModelChange)="onSearchInput($event)"
            (blur)="closeResultsDelayed()"
          />
          @if (showResults() && (results().length > 0 || externalResults().length > 0)) {
            <div class="search-dropdown">
              @for (g of results(); track g.id) {
                <a [routerLink]="['/library', g.id]" class="search-item" (click)="clearSearch()">
                  <span class="s-title">{{ g.title }}</span>
                  <span class="s-meta">{{ g.genres.slice(0, 2).join(', ') || 'Game' }}</span>
                </a>
              }
              @if (rawgConfigured() && externalResults().length > 0) {
                <div class="search-section-label">External catalog (RAWG)</div>
                @for (g of externalResults(); track g.rawgId) {
                  <button
                    type="button"
                    class="search-item external"
                    (click)="addExternalToWishlist(g.title)"
                  >
                    <span class="s-title">{{ g.title }}</span>
                    <span class="s-meta">Add to wishlist</span>
                  </button>
                }
              }
              @if (searchMessage()) {
                <div class="search-message">{{ searchMessage() }}</div>
              }
            </div>
          }
        </div>
      </div>

      <div class="right">
        @if (auth.currentUser(); as user) {
          <span class="gv-badge gv-badge-neutral currency-tag">{{ user.preferredCurrency }}</span>

          <div class="user-menu-wrap">
            <button class="user-trigger" type="button" (click)="menuOpen.set(!menuOpen())">
              <div class="avatar">
                @if (user.avatarUrl) {
                  <img [src]="user.avatarUrl" [alt]="user.username" />
                } @else {
                  <span>{{ user.username.charAt(0).toUpperCase() }}</span>
                }
              </div>
              <span class="username">{{ user.username }}</span>
              <mat-icon>expand_more</mat-icon>
            </button>

            @if (menuOpen()) {
              <div class="dropdown-menu">
                <a routerLink="/profile" class="menu-item" (click)="menuOpen.set(false)">
                  <mat-icon>person</mat-icon> Profile
                </a>
                <a routerLink="/settings" class="menu-item" (click)="menuOpen.set(false)">
                  <mat-icon>settings</mat-icon> Settings
                </a>
                <button class="menu-item danger" type="button" (click)="logout()">
                  <mat-icon>logout</mat-icon> Sign out
                </button>
              </div>
            }
          </div>
        }
      </div>
    </header>
  `,
  styles: [
    `
      .topbar {
        height: 64px;
        background: rgba(17, 21, 29, 0.88);
        backdrop-filter: blur(12px);
        border-bottom: 1px solid #252d3a;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 24px;
        position: sticky;
        top: 0;
        z-index: 30;
        gap: 16px;
      }
      .left {
        display: flex;
        align-items: center;
        gap: 12px;
        flex: 1;
        max-width: 480px;
      }
      .menu-btn {
        display: none;
        background: transparent;
        border: 1px solid #252d3a;
        color: #f1f5f9;
        border-radius: 8px;
        padding: 6px;
        cursor: pointer;
      }
      .search-box {
        position: relative;
        flex: 1;
      }
      .search-icon {
        position: absolute;
        left: 11px;
        top: 50%;
        transform: translateY(-50%);
        color: #64748b;
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .search-input {
        width: 100%;
        background: #090b10;
        border: 1px solid #252d3a;
        border-radius: 9px;
        padding: 8px 12px 8px 36px;
        color: #f1f5f9;
        font-size: 0.86rem;
        outline: none;
        &:focus {
          border-color: #8b5cf6;
        }
      }
      .search-dropdown {
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        right: 0;
        background: #171d28;
        border: 1px solid #252d3a;
        border-radius: 10px;
        box-shadow: 0 16px 32px rgba(0, 0, 0, 0.5);
        z-index: 60;
        overflow: hidden;
      }
      .search-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 14px;
        border-bottom: 1px solid #222a36;
        font-size: 0.85rem;
        &:hover {
          background: rgba(139, 92, 246, 0.14);
        }
      }
      .s-title {
        font-weight: 600;
        color: #f1f5f9;
      }
      .s-meta {
        font-size: 0.75rem;
        color: #94a3b8;
      }
      .search-section-label {
        padding: 8px 14px 4px;
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #64748b;
      }
      .search-item.external {
        width: 100%;
        background: transparent;
        border: none;
        border-bottom: 1px solid #222a36;
        color: inherit;
        font-family: inherit;
        cursor: pointer;
        text-align: left;
      }
      .search-message {
        padding: 8px 14px;
        font-size: 0.78rem;
        color: #a5f3fc;
      }
      .right {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .user-menu-wrap {
        position: relative;
      }
      .user-trigger {
        display: flex;
        align-items: center;
        gap: 9px;
        background: #171d28;
        border: 1px solid #252d3a;
        border-radius: 9px;
        padding: 5px 10px 5px 6px;
        color: #f1f5f9;
        cursor: pointer;
      }
      .avatar {
        width: 28px;
        height: 28px;
        border-radius: 7px;
        background: linear-gradient(135deg, #8b5cf6, #06b6d4);
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 700;
        font-size: 0.8rem;
        overflow: hidden;
        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }
      .username {
        font-size: 0.85rem;
        font-weight: 600;
      }
      .dropdown-menu {
        position: absolute;
        right: 0;
        top: calc(100% + 8px);
        width: 180px;
        background: #171d28;
        border: 1px solid #252d3a;
        border-radius: 10px;
        padding: 6px;
        box-shadow: 0 16px 32px rgba(0, 0, 0, 0.5);
      }
      .menu-item {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 9px 10px;
        background: transparent;
        border: none;
        border-radius: 7px;
        color: #e2e8f0;
        font-size: 0.85rem;
        cursor: pointer;
        text-align: left;
        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
        }
        &:hover {
          background: rgba(255, 255, 255, 0.06);
        }
        &.danger {
          color: #f87171;
        }
      }

      @media (max-width: 960px) {
        .menu-btn {
          display: inline-flex;
        }
        .currency-tag,
        .username {
          display: none;
        }
      }
    `,
  ],
})
export class TopbarComponent {
  readonly auth = inject(AuthService);
  private readonly gameService = inject(GameService);
  private readonly wishlistService = inject(WishlistService);

  readonly toggleMenu = output<void>();
  readonly menuOpen = signal(false);
  readonly showResults = signal(false);
  readonly results = signal<GameDto[]>([]);
  readonly externalResults = signal<
    Array<{ rawgId: number; title: string; coverImage: string | null; genres: string[] }>
  >([]);
  readonly rawgConfigured = signal(false);
  readonly searchMessage = signal('');
  searchTerm = '';
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  onSearchInput(term: string): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    if (!term.trim()) {
      this.results.set([]);
      this.externalResults.set([]);
      this.searchMessage.set('');
      this.showResults.set(false);
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.gameService.searchGames(term.trim()).subscribe({
        next: (res) => {
          this.results.set(res.local);
          this.externalResults.set(res.external);
          this.rawgConfigured.set(res.rawgConfigured);
          this.showResults.set(true);
        },
        error: (err) => {
          this.results.set([]);
          this.externalResults.set([]);
          this.searchMessage.set(err?.error?.message || 'Search failed.');
        },
      });
    }, 250);
  }

  addExternalToWishlist(title: string): void {
    this.searchMessage.set('');
    this.wishlistService
      .addToWishlist({
        title,
        currency: this.auth.currentUser()?.preferredCurrency || 'USD',
      })
      .subscribe({
        next: () => this.searchMessage.set(`"${title}" added to your wishlist.`),
        error: (err) =>
          this.searchMessage.set(err?.error?.message || 'Could not add to wishlist.'),
      });
  }

  closeResultsDelayed(): void {
    setTimeout(() => this.showResults.set(false), 180);
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.results.set([]);
    this.externalResults.set([]);
    this.searchMessage.set('');
    this.showResults.set(false);
  }

  logout(): void {
    this.menuOpen.set(false);
    this.auth.logout();
  }
}
