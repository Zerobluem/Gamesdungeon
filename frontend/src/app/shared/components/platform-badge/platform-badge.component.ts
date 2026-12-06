import { Component, input } from '@angular/core';

@Component({
  selector: 'gv-platform-badge',
  standalone: true,
  template: `
    <span class="p-badge" [class.steam]="slug() === 'steam'" [class.epic]="slug() === 'epic'">
      <span class="dot"></span>
      {{ slug() === 'steam' ? 'Steam' : 'Epic' }}
    </span>
  `,
  styles: [
    `
      .p-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        border-radius: 6px;
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.02em;
      }
      .dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
      }
      .steam {
        background: rgba(6, 182, 212, 0.14);
        color: #67e8f9;
        border: 1px solid rgba(6, 182, 212, 0.28);
        .dot {
          background: #22d3ee;
        }
      }
      .epic {
        background: rgba(139, 92, 246, 0.16);
        color: #ddd6fe;
        border: 1px solid rgba(139, 92, 246, 0.32);
        .dot {
          background: #a78bfa;
        }
      }
    `,
  ],
})
export class PlatformBadgeComponent {
  readonly slug = input.required<'steam' | 'epic'>();
}
