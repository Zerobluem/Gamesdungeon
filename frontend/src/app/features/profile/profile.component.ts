import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserStatistics } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { UserService } from '../../core/services/user.service';
import { PlatformBadgeComponent } from '../../shared/components/platform-badge/platform-badge.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { PlaytimePipe } from '../../shared/pipes/playtime.pipe';

@Component({
  selector: 'gv-profile',
  standalone: true,
  imports: [DatePipe, RouterLink, StatCardComponent, PlatformBadgeComponent, PlaytimePipe],
  template: `
    <div class="page-header">
      <div>
        <h1>Gamer Profile</h1>
        <p>Your GameVault identity and library highlights.</p>
      </div>
      <a routerLink="/settings" class="gv-btn gv-btn-ghost">Edit Settings</a>
    </div>

    @if (error()) {
      <div class="alert-banner alert-error">{{ error() }}</div>
    }

    @if (auth.currentUser(); as user) {
      <div class="gv-card profile-banner">
        <div class="big-avatar">
          @if (user.avatarUrl) {
            <img [src]="user.avatarUrl" [alt]="user.username" />
          } @else {
            <span>{{ user.username.charAt(0).toUpperCase() }}</span>
          }
        </div>
        <div>
          <h2 class="font-display" style="margin: 0 0 6px;">{{ user.username }}</h2>
          <div class="muted">{{ user.email }}</div>
          <div style="margin-top: 8px; display: flex; gap: 8px; flex-wrap: wrap;">
            <span class="gv-badge gv-badge-neutral">Member since {{ user.createdAt | date: 'mediumDate' }}</span>
            <span class="gv-badge gv-badge-violet">Visibility: {{ user.profileVisibility }}</span>
            <span class="gv-badge gv-badge-cyan">Currency: {{ user.preferredCurrency }}</span>
          </div>
        </div>
      </div>
    }

    @if (stats(); as s) {
      <div class="kpi-grid" style="margin-top: 20px;">
        <gv-stat-card label="Unique Games" [value]="s.uniqueGames" icon="sports_esports" accent="violet" />
        <gv-stat-card label="Total Playtime" [value]="s.totalPlaytimeMinutes | playtime" icon="schedule" accent="cyan" />
        <gv-stat-card label="Duplicates" [value]="s.duplicateGamesCount" icon="content_copy" accent="amber" />
        <gv-stat-card label="Wishlist Items" [value]="s.wishlistCount" icon="bookmark" accent="green" />
      </div>

      <section class="gv-card" style="margin-top: 20px;">
        <h2>Favorite / Most Played Titles</h2>
        @if (s.favoriteGames.length === 0) {
          <p class="muted">Playtime highlights will appear after syncing Steam or logging hours.</p>
        } @else {
          <div class="fav-list">
            @for (g of s.favoriteGames; track g.gameId) {
              <a [routerLink]="['/library', g.gameId]" class="fav-row">
                <div style="display: flex; align-items: center; gap: 10px;">
                  <strong>{{ g.title }}</strong>
                  <gv-platform-badge [slug]="g.platform" />
                </div>
                <span class="gv-badge gv-badge-cyan">{{ g.playtimeMinutes | playtime }}</span>
              </a>
            }
          </div>
        }
      </section>
    }
  `,
  styles: [
    `
      .profile-banner {
        display: flex;
        align-items: center;
        gap: 20px;
      }
      .big-avatar {
        width: 72px;
        height: 72px;
        border-radius: 16px;
        background: linear-gradient(135deg, #8b5cf6, #06b6d4);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.8rem;
        font-weight: 700;
        overflow: hidden;
        flex-shrink: 0;
        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 16px;
      }
      .fav-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin-top: 12px;
      }
      .fav-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px;
        border-radius: 8px;
        background: rgba(9, 11, 16, 0.55);
        border: 1px solid #222a36;
      }
      .muted {
        color: #94a3b8;
        font-size: 0.88rem;
      }
    `,
  ],
})
export class ProfileComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly userService = inject(UserService);

  readonly stats = signal<UserStatistics | null>(null);
  readonly error = signal('');

  ngOnInit(): void {
    this.userService.getStatistics().subscribe({
      next: (s) => this.stats.set(s),
      error: (err) => this.error.set(err?.error?.message || 'Failed to load your statistics.'),
    });
  }
}
