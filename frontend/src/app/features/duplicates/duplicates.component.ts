import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DuplicatesResponse } from '../../core/models/library.model';
import { LibraryService } from '../../core/services/library.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PlatformBadgeComponent } from '../../shared/components/platform-badge/platform-badge.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { CurrencyEstimatePipe } from '../../shared/pipes/currency-estimate.pipe';
import { PlaytimePipe } from '../../shared/pipes/playtime.pipe';

@Component({
  selector: 'gv-duplicates',
  standalone: true,
  imports: [
    RouterLink,
    StatCardComponent,
    PlatformBadgeComponent,
    EmptyStateComponent,
    CurrencyEstimatePipe,
    PlaytimePipe,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Cross-Platform Duplicate Intelligence</h1>
        <p>Identify titles owned across both Steam and Epic Games Store and review fuzzy title suggestions.</p>
      </div>
    </div>

    @if (loading()) {
      <div class="gv-card">Analyzing library for duplicates...</div>
    } @else {
      @if (error()) {
        <div class="alert-banner alert-error">{{ error() }}</div>
      }
      @if (data(); as d) {
      <div class="kpi-grid">
        <gv-stat-card
          label="Duplicated Titles"
          [value]="d.totalDuplicatedGames"
          subtitle="Confirmed multi-platform games"
          icon="content_copy"
          accent="amber"
        />
        <gv-stat-card
          label="Redundant Copies"
          [value]="d.potentialRedundantCopies"
          subtitle="Extra platform licenses"
          icon="layers"
          accent="violet"
        />
        <gv-stat-card
          label="Est. Duplicate Value"
          [value]="d.estimatedDuplicateValueUsd | currencyEstimate: 'USD'"
          subtitle="Estimated based on cached prices"
          icon="savings"
          accent="cyan"
        />
      </div>

      <section class="gv-card" style="margin-bottom: 20px;">
        <h2>Confirmed Multi-Platform Duplicates</h2>
        @if (d.exactDuplicates.length === 0) {
          <gv-empty-state
            icon="check_circle_outline"
            title="No exact multi-platform duplicates detected"
            description="Every game in your library currently maps to a single platform copy, or no shared titles were found between Steam and Epic."
          />
        } @else {
          <div class="dup-list">
            @for (dup of d.exactDuplicates; track dup.gameId) {
              <div class="dup-card">
                <div class="dup-head">
                  <a [routerLink]="['/library', dup.gameId]" class="dup-title">{{ dup.title }}</a>
                  <span class="gv-badge gv-badge-neutral">Combined: {{ dup.totalPlaytimeMinutes | playtime }}</span>
                </div>
                <div class="copies-grid">
                  @for (p of dup.platforms; track p.platformId) {
                    <div class="copy-pill">
                      <gv-platform-badge [slug]="p.platformSlug" />
                      <span class="muted">{{ p.ownershipType }}</span>
                      <span>{{ p.playtimeMinutes | playtime }}</span>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        }
      </section>

      @if (d.fuzzySuggestions.length > 0) {
        <section class="gv-card">
          <h2>Fuzzy Title Suggestions (Manual Review Required)</h2>
          <p class="muted" style="margin-top: 4px;">
            GameVault never auto-merges distinct editions or similar names without your confirmation.
          </p>
          <div class="dup-list">
            @for (sug of d.fuzzySuggestions; track sug.sourceGameId + sug.targetGameId) {
              <div class="dup-card">
                <div class="sug-row">
                  <div>
                    <strong>{{ sug.sourceTitle }}</strong> ({{ sug.sourcePlatforms.join(', ') }})
                    <span class="muted" style="margin: 0 8px;">↔</span>
                    <strong>{{ sug.targetTitle }}</strong> ({{ sug.targetPlatforms.join(', ') }})
                    <span class="gv-badge gv-badge-cyan" style="margin-left: 8px;">
                      {{ (sug.similarityScore * 100).toFixed(0) }}% match
                    </span>
                    @if (sug.editionMismatchWarning) {
                      <span class="gv-badge gv-badge-warning" style="margin-left: 6px;">
                        Edition / DLC difference detected
                      </span>
                    }
                  </div>
                  <div class="sug-actions">
                    <button
                      type="button"
                      class="gv-btn gv-btn-primary"
                      (click)="resolve(sug.sourceGameId, sug.targetGameId, 'merge')"
                    >
                      Merge
                    </button>
                    <button
                      type="button"
                      class="gv-btn gv-btn-ghost"
                      (click)="resolve(sug.sourceGameId, sug.targetGameId, 'dismiss')"
                    >
                      Keep Separate
                    </button>
                  </div>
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
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 16px;
        margin-bottom: 20px;
      }
      .dup-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
        margin-top: 14px;
      }
      .dup-card {
        padding: 14px 16px;
        border-radius: 10px;
        background: rgba(9, 11, 16, 0.55);
        border: 1px solid #252d3a;
      }
      .dup-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 10px;
      }
      .dup-title {
        font-weight: 700;
        font-size: 1rem;
        &:hover {
          color: #a78bfa;
        }
      }
      .copies-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .copy-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 10px;
        border-radius: 8px;
        background: #171d28;
        border: 1px solid #252d3a;
        font-size: 0.82rem;
      }
      .sug-row {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
      }
      .sug-actions {
        display: flex;
        gap: 8px;
      }
      .muted {
        color: #94a3b8;
      }
    `,
  ],
})
export class DuplicatesComponent implements OnInit {
  private readonly libraryService = inject(LibraryService);

  readonly loading = signal(true);
  readonly error = signal('');
  readonly data = signal<DuplicatesResponse | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.libraryService.getDuplicates().subscribe({
      next: (res) => {
        this.data.set(res);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to analyze duplicates.');
        this.loading.set(false);
      },
    });
  }

  resolve(sourceGameId: string, targetGameId: string, action: 'merge' | 'dismiss'): void {
    this.libraryService.resolveDuplicate({ sourceGameId, targetGameId, action }).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(err?.error?.message || 'Could not save the resolution.'),
    });
  }
}
