import { Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'gv-empty-state',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <div class="empty-box gv-card">
      <div class="empty-icon">
        <mat-icon>{{ icon() }}</mat-icon>
      </div>
      <h3>{{ title() }}</h3>
      <p>{{ description() }}</p>
      @if (actionLabel()) {
        <button class="gv-btn gv-btn-primary" type="button" (click)="action.emit()">
          {{ actionLabel() }}
        </button>
      }
    </div>
  `,
  styles: [
    `
      .empty-box {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        padding: 44px 24px;
        gap: 10px;
      }
      .empty-icon {
        width: 54px;
        height: 54px;
        border-radius: 14px;
        background: rgba(139, 92, 246, 0.14);
        border: 1px solid rgba(139, 92, 246, 0.3);
        color: #a78bfa;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 6px;
        mat-icon {
          font-size: 28px;
          width: 28px;
          height: 28px;
        }
      }
      h3 {
        margin: 0;
        font-size: 1.15rem;
      }
      p {
        margin: 0 0 8px;
        color: #94a3b8;
        max-width: 460px;
        font-size: 0.9rem;
        line-height: 1.5;
      }
    `,
  ],
})
export class EmptyStateComponent {
  readonly icon = input<string>('sports_esports');
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly actionLabel = input<string>('');
  readonly action = output<void>();
}
