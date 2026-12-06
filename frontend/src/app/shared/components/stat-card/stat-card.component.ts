import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'gv-stat-card',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <div class="stat-card gv-card">
      <div class="stat-top">
        <span class="stat-label">{{ label() }}</span>
        <div class="stat-icon" [class]="'accent-' + accent()">
          <mat-icon>{{ icon() }}</mat-icon>
        </div>
      </div>
      <div class="stat-value font-display">{{ value() }}</div>
      @if (subtitle()) {
        <div class="stat-sub">{{ subtitle() }}</div>
      }
    </div>
  `,
  styles: [
    `
      .stat-card {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 18px 20px;
      }
      .stat-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .stat-label {
        font-size: 0.82rem;
        color: #94a3b8;
        font-weight: 500;
      }
      .stat-icon {
        width: 34px;
        height: 34px;
        border-radius: 9px;
        display: flex;
        align-items: center;
        justify-content: center;
        mat-icon {
          font-size: 19px;
          width: 19px;
          height: 19px;
        }
      }
      .accent-violet {
        background: rgba(139, 92, 246, 0.16);
        color: #a78bfa;
      }
      .accent-cyan {
        background: rgba(6, 182, 212, 0.16);
        color: #22d3ee;
      }
      .accent-green {
        background: rgba(34, 197, 94, 0.15);
        color: #4ade80;
      }
      .accent-amber {
        background: rgba(245, 158, 11, 0.15);
        color: #fbbf24;
      }
      .stat-value {
        font-size: 1.65rem;
        font-weight: 700;
        color: #f1f5f9;
        line-height: 1.15;
      }
      .stat-sub {
        font-size: 0.77rem;
        color: #64748b;
      }
    `,
  ],
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly subtitle = input<string>('');
  readonly icon = input<string>('analytics');
  readonly accent = input<'violet' | 'cyan' | 'green' | 'amber'>('violet');
}
