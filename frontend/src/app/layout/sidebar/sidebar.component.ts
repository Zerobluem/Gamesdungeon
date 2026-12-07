import { Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';

interface NavItem {
  label: string;
  route: string;
  icon: string;
}

@Component({
  selector: 'gv-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, MatIconModule],
  template: `
    <aside class="sidebar" [class.open]="mobileOpen()">
      <div class="brand">
        <div class="brand-mark">
          <mat-icon>sports_esports</mat-icon>
        </div>
        <div>
          <span class="brand-name font-display">GameVault</span>
          <span class="brand-sub">Collection Intelligence</span>
        </div>
      </div>

      <nav class="nav-list">
        @for (item of navItems; track item.route) {
          <a
            [routerLink]="item.route"
            routerLinkActive="active"
            class="nav-link"
            (click)="navigate.emit()"
          >
            <mat-icon>{{ item.icon }}</mat-icon>
            <span>{{ item.label }}</span>
          </a>
        }
      </nav>

      <div class="sidebar-footer">
        <div class="soa-pill">
          <span class="status-dot"></span>
          <span>Steam + Epic Unified</span>
        </div>
      </div>
    </aside>
  `,
  styles: [
    `
      .sidebar {
        width: 248px;
        height: 100vh;
        background: #11151d;
        border-right: 1px solid #252d3a;
        display: flex;
        flex-direction: column;
        padding: 20px 14px;
        position: sticky;
        top: 0;
        flex-shrink: 0;
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 4px 10px 22px;
        border-bottom: 1px solid #1e2633;
        margin-bottom: 16px;
      }
      .brand-mark {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        background: linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        box-shadow: 0 4px 16px rgba(139, 92, 246, 0.35);
      }
      .brand-name {
        display: block;
        font-size: 1.15rem;
        font-weight: 700;
        color: #f1f5f9;
      }
      .brand-sub {
        display: block;
        font-size: 0.72rem;
        color: #64748b;
      }

      .nav-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
      }
      .nav-link {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 12px;
        border-radius: 9px;
        color: #94a3b8;
        font-size: 0.9rem;
        font-weight: 500;
        transition: all 0.16s ease;

        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
        }

        &:hover {
          background: rgba(255, 255, 255, 0.04);
          color: #f1f5f9;
        }

        &.active {
          background: linear-gradient(90deg, rgba(139, 92, 246, 0.2) 0%, rgba(6, 182, 212, 0.08) 100%);
          color: #f1f5f9;
          border: 1px solid rgba(139, 92, 246, 0.32);
          mat-icon {
            color: #a78bfa;
          }
        }
      }

      .sidebar-footer {
        padding-top: 14px;
        border-top: 1px solid #1e2633;
      }
      .soa-pill {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        border-radius: 8px;
        background: rgba(23, 29, 40, 0.8);
        font-size: 0.78rem;
        color: #94a3b8;
      }
      .status-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #22c55e;
      }

      @media (max-width: 960px) {
        .sidebar {
          position: fixed;
          left: -260px;
          z-index: 50;
          transition: left 0.22s ease;
          &.open {
            left: 0;
          }
        }
      }
    `,
  ],
})
export class SidebarComponent {
  readonly mobileOpen = input<boolean>(false);
  readonly navigate = output<void>();

  readonly navItems: NavItem[] = [
    { label: 'Dashboard', route: '/dashboard', icon: 'dashboard' },
    { label: 'My Library', route: '/library', icon: 'grid_view' },
    { label: 'Analytics', route: '/analytics', icon: 'insights' },
    { label: 'Achievements', route: '/achievements', icon: 'emoji_events' },
    { label: 'Duplicates', route: '/duplicates', icon: 'content_copy' },
    { label: 'Wishlist', route: '/wishlist', icon: 'bookmark_border' },
    { label: 'Pricing', route: '/pricing', icon: 'price_check' },
    { label: 'Platforms', route: '/platforms', icon: 'hub' },
    { label: 'Profile', route: '/profile', icon: 'person_outline' },
    { label: 'Settings', route: '/settings', icon: 'tune' },
  ];
}
