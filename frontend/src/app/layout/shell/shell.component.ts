import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent } from '../topbar/topbar.component';

@Component({
  selector: 'gv-shell',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, TopbarComponent],
  template: `
    <div class="shell">
      <gv-sidebar [mobileOpen]="mobileOpen()" (navigate)="mobileOpen.set(false)" />
      @if (mobileOpen()) {
        <div class="backdrop" (click)="mobileOpen.set(false)"></div>
      }
      <div class="main-area">
        <gv-topbar (toggleMenu)="mobileOpen.set(!mobileOpen())" />
        <main class="content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: [
    `
      .shell {
        display: flex;
        min-height: 100vh;
        background: #090b10;
      }
      .main-area {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }
      .content {
        flex: 1;
        padding: 26px 28px 40px;
        max-width: 1440px;
        width: 100%;
        margin: 0 auto;
      }
      .backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.6);
        z-index: 40;
      }
      @media (max-width: 640px) {
        .content {
          padding: 18px 16px 32px;
        }
      }
    `,
  ],
})
export class ShellComponent {
  readonly mobileOpen = signal(false);
}
