import { DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { EpicPreviewItem } from '../../core/models/library.model';
import { PlatformStatus, PlatformsOverview } from '../../core/models/platform.model';
import { LibraryService } from '../../core/services/library.service';
import { PlatformService } from '../../core/services/platform.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'gv-platforms',
  standalone: true,
  imports: [FormsModule, MatIconModule, DatePipe],
  template: `
    <div class="page-header">
      <div>
        <h1>Platform Integrations</h1>
        <p>Connect Steam via official OpenID or import your Epic Games Store library via CSV / JSON.</p>
      </div>
    </div>

    @if (bannerMessage()) {
      <div class="alert-banner" [class.alert-success]="bannerType() === 'success'" [class.alert-warning]="bannerType() === 'warning'" [class.alert-error]="bannerType() === 'error'">
        <mat-icon>{{ bannerType() === 'error' ? 'error_outline' : 'info' }}</mat-icon>
        <span>{{ bannerMessage() }}</span>
      </div>
    }

    @if (loadError()) {
      <div class="alert-banner alert-error">{{ loadError() }}</div>
    }

    @if (overview(); as ov) {
      <div class="platforms-grid">
        <!-- STEAM CARD -->
        @if (getPlatform(ov, 'steam'); as steam) {
          <section class="gv-card platform-card">
            <div class="p-head">
              <div>
                <h2>Steam</h2>
                <span class="sub">Automated OpenID + Steam Web API</span>
              </div>
              <span class="gv-badge" [class.gv-badge-success]="steam.connectionStatus === 'connected'" [class.gv-badge-neutral]="steam.connectionStatus !== 'connected'">
                {{ steam.connectionStatus }}
              </span>
            </div>

            @if (!ov.steamApiConfigured) {
              <div class="alert-banner alert-warning">
                <mat-icon>warning</mat-icon>
                <span>
                  Server STEAM_API_KEY is not configured. OpenID account linking works, while library sync requires a Steam Web API key in server environment secrets.
                  <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noopener">Get a Steam Web API key</a>
                </span>
              </div>
            }

            @if (steam.connectionStatus === 'connected') {
              <div class="steam-profile">
                @if (steam.externalAvatar) {
                  <img [src]="steam.externalAvatar" [alt]="steam.externalUsername || 'Steam'" />
                }
                <div>
                  <div class="p-username">{{ steam.externalUsername }}</div>
                  <div class="muted">SteamID64: {{ steam.externalId }}</div>
                  <div class="muted">
                    Last Sync: {{ steam.lastSyncedAt ? (steam.lastSyncedAt | date: 'medium') : 'Never synced' }}
                  </div>
                </div>
              </div>

              <p class="privacy-note">
                Note: Steam library imports require your Steam Profile & "Game details" privacy setting to be Public.
              </p>

              <div class="p-actions">
                <button type="button" class="gv-btn gv-btn-primary" (click)="syncSteam()" [disabled]="syncingSteam()">
                  <mat-icon>sync</mat-icon>
                  {{ syncingSteam() ? 'Synchronizing...' : 'Sync Steam Library' }}
                </button>
                <button type="button" class="gv-btn gv-btn-danger" (click)="disconnectSteam()">
                  Disconnect
                </button>
              </div>
            } @else {
              <p class="muted">
                Authenticate directly with Valve Steam OpenID without sharing your Steam password with GameVault.
              </p>
              <div class="p-actions">
                <button type="button" class="gv-btn gv-btn-secondary" (click)="connectSteam()">
                  <mat-icon>link</mat-icon> Connect Steam via OpenID
                </button>
              </div>
            }
          </section>
        }

        <!-- EPIC CARD -->
        @if (getPlatform(ov, 'epic'); as epic) {
          <section class="gv-card platform-card">
            <div class="p-head">
              <div>
                <h2>Epic Games Store</h2>
                <span class="sub">CSV / JSON Library Import & Manual Entry</span>
              </div>
              <span class="gv-badge" [class.gv-badge-violet]="epic.connectionStatus === 'imported'" [class.gv-badge-neutral]="epic.connectionStatus !== 'imported'">
                {{ epic.connectionStatus }}
              </span>
            </div>

            <div class="alert-banner alert-info">
              Epic Games Store does not offer a public third-party library OAuth API. Upload an exported CSV or JSON list below to preview, match, and import your games honestly (playtime stays unrecorded unless provided).
            </div>

            <div class="muted" style="margin-bottom: 12px;">
              Last Import: {{ epic.lastSyncedAt ? (epic.lastSyncedAt | date: 'medium') : 'Not imported yet' }}
            </div>

            <div class="upload-box">
              <label class="gv-label">Upload Epic Library (.csv or .json, max 5 MB)</label>
              <input
                type="file"
                accept=".csv,.json,text/csv,application/json"
                (change)="onEpicFileSelected($event)"
                class="gv-input"
              />
              <div class="sample-hint">
                CSV columns supported: <code>title,ownership_type,playtime_minutes,acquired_at</code>
              </div>
            </div>
          </section>
        }
      </div>

      <!-- EPIC PREVIEW WIZARD -->
      @if (epicPreview().length > 0) {
        <section class="gv-card" style="margin-top: 20px;">
          <div class="p-head">
            <div>
              <h2>Epic Import Preview ({{ epicPreview().length }} games)</h2>
              <span class="sub">Edit titles, adjust ownership types, or remove entries before saving to MySQL.</span>
            </div>
            <div class="p-actions">
              <button type="button" class="gv-btn gv-btn-ghost" (click)="epicPreview.set([])">Cancel</button>
              <button type="button" class="gv-btn gv-btn-primary" (click)="confirmEpicImport()" [disabled]="confirmingEpic()">
                {{ confirmingEpic() ? 'Importing...' : 'Confirm & Save Import' }}
              </button>
            </div>
          </div>

          <div class="preview-table-wrap">
            <table class="preview-table">
              <thead>
                <tr>
                  <th>Title (Editable)</th>
                  <th>Catalog Match</th>
                  <th>Ownership</th>
                  <th>Playtime (min)</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (item of epicPreview(); track item.rowIndex; let i = $index) {
                  <tr>
                    <td>
                      <input class="gv-input" [(ngModel)]="item.title" />
                    </td>
                    <td>
                      @if (item.matchStatus === 'matched_exact') {
                        <span class="gv-badge gv-badge-success">Exact: {{ item.matchedTitle }}</span>
                      } @else if (item.matchStatus === 'matched_fuzzy') {
                        <span class="gv-badge gv-badge-warning">
                          Fuzzy ({{ (item.similarityScore * 100).toFixed(0) }}%): {{ item.matchedTitle }}
                        </span>
                      } @else {
                        <span class="gv-badge gv-badge-neutral">New Catalog Entry</span>
                      }
                    </td>
                    <td>
                      <select class="gv-select" [(ngModel)]="item.ownershipType">
                        <option value="purchased">Purchased</option>
                        <option value="free_giveaway">Free Giveaway</option>
                        <option value="free_to_play">Free-to-Play</option>
                        <option value="subscription">Subscription</option>
                        <option value="manual">Manual</option>
                      </select>
                    </td>
                    <td class="muted">{{ item.playtimeMinutes ?? 'Unrecorded' }}</td>
                    <td>
                      <button type="button" class="gv-btn gv-btn-danger" (click)="removePreviewRow(i)">Remove</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      <!-- SYNC HISTORY -->
      @if (ov.recentSyncs.length > 0) {
        <section class="gv-card" style="margin-top: 20px;">
          <h2>Recent Synchronization History</h2>
          <div class="preview-table-wrap">
            <table class="preview-table">
              <thead>
                <tr>
                  <th>Platform</th>
                  <th>Status</th>
                  <th>Imported</th>
                  <th>Updated</th>
                  <th>Started</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                @for (s of ov.recentSyncs; track s.id) {
                  <tr>
                    <td>{{ s.platformName }}</td>
                    <td>
                      <span class="gv-badge" [class.gv-badge-success]="s.status === 'success'" [class.gv-badge-warning]="s.status === 'partial'" [class.gv-badge-danger]="s.status === 'failed'">
                        {{ s.status }}
                      </span>
                    </td>
                    <td>{{ s.gamesImported }}</td>
                    <td>{{ s.gamesUpdated }}</td>
                    <td class="muted">{{ s.startedAt | date: 'short' }}</td>
                    <td class="muted">{{ s.errorMessage || '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
    }
  `,
  styles: [
    `
      .platforms-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
        gap: 18px;
      }
      .platform-card {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .p-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        h2 {
          margin: 0;
          font-size: 1.2rem;
        }
      }
      .sub {
        font-size: 0.82rem;
        color: #94a3b8;
      }
      .steam-profile {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 12px;
        border-radius: 10px;
        background: rgba(9, 11, 16, 0.55);
        border: 1px solid #222a36;
        img {
          width: 52px;
          height: 52px;
          border-radius: 10px;
        }
      }
      .p-username {
        font-weight: 700;
        font-size: 1rem;
      }
      .privacy-note {
        font-size: 0.8rem;
        color: #94a3b8;
        margin: 0;
      }
      .p-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: auto;
      }
      .upload-box {
        padding: 14px;
        border: 1px dashed #334155;
        border-radius: 10px;
        background: rgba(9, 11, 16, 0.45);
      }
      .sample-hint {
        margin-top: 8px;
        font-size: 0.78rem;
        color: #94a3b8;
      }
      .preview-table-wrap {
        overflow-x: auto;
        margin-top: 12px;
      }
      .preview-table {
        width: 100%;
        border-collapse: collapse;
        th,
        td {
          padding: 10px;
          text-align: left;
          border-bottom: 1px solid #222a36;
          font-size: 0.85rem;
        }
        th {
          color: #94a3b8;
        }
      }
      .muted {
        color: #94a3b8;
        font-size: 0.83rem;
      }
    `,
  ],
})
export class PlatformsComponent implements OnInit, OnDestroy {
  private readonly platformService = inject(PlatformService);
  private readonly libraryService = inject(LibraryService);

  readonly overview = signal<PlatformsOverview | null>(null);
  readonly loadError = signal('');
  readonly syncingSteam = signal(false);
  readonly confirmingEpic = signal(false);
  readonly epicPreview = signal<EpicPreviewItem[]>([]);
  readonly bannerMessage = signal('');
  readonly bannerType = signal<'success' | 'warning' | 'error'>('success');

  private readonly expectedOrigin = environment.apiOrigin || window.location.origin;

  private readonly messageHandler = (event: MessageEvent) => {
    // The Steam OpenID bridge page is served by the API origin; only trust
    // messages that come from exactly that origin.
    if (event.origin !== this.expectedOrigin) {
      return;
    }
    if (event.data?.type === 'STEAM_AUTH_SUCCESS') {
      this.bannerType.set('success');
      this.bannerMessage.set(`Steam account (${event.data.steamId}) linked! Click Sync Steam Library to import games.`);
      this.loadPlatforms();
    } else if (event.data?.type === 'STEAM_AUTH_ERROR') {
      this.bannerType.set('error');
      this.bannerMessage.set(event.data.message || 'Steam OpenID authentication failed.');
    }
  };

  ngOnInit(): void {
    window.addEventListener('message', this.messageHandler);
    this.loadPlatforms();
  }

  ngOnDestroy(): void {
    window.removeEventListener('message', this.messageHandler);
  }

  loadPlatforms(): void {
    this.loadError.set('');
    this.platformService.getPlatforms().subscribe({
      next: (res) => this.overview.set(res),
      error: (err) =>
        this.loadError.set(err?.error?.message || 'Failed to load platform statuses.'),
    });
  }

  getPlatform(ov: PlatformsOverview, slug: 'steam' | 'epic'): PlatformStatus | undefined {
    return ov.platforms.find((p) => p.slug === slug);
  }

  connectSteam(): void {
    this.platformService.getSteamAuthUrl().subscribe({
      next: (url) => {
        const popup = window.open(url, 'steam_openid', 'width=820,height=720');
        if (!popup) {
          this.bannerType.set('warning');
          this.bannerMessage.set('Popup blocked. Please allow popups for this site to sign in with Steam.');
        }
      },
      error: (err) => {
        this.bannerType.set('error');
        this.bannerMessage.set(err?.error?.message || 'Unable to initiate Steam OpenID.');
      },
    });
  }

  syncSteam(): void {
    this.syncingSteam.set(true);
    this.bannerMessage.set('');
    this.platformService.syncSteamLibrary().subscribe({
      next: (res) => {
        this.syncingSteam.set(false);
        if (res.status === 'partial' && res.warning) {
          this.bannerType.set('warning');
          this.bannerMessage.set(res.warning);
        } else {
          this.bannerType.set('success');
          this.bannerMessage.set(
            `Steam sync finished: ${res.gamesImported} imported, ${res.gamesUpdated} updated.`
          );
        }
        this.loadPlatforms();
      },
      error: (err) => {
        this.syncingSteam.set(false);
        this.bannerType.set('error');
        this.bannerMessage.set(err?.error?.message || 'Steam synchronization failed.');
        this.loadPlatforms();
      },
    });
  }

  disconnectSteam(): void {
    this.platformService.disconnectSteam().subscribe({
      next: () => {
        this.bannerType.set('success');
        this.bannerMessage.set('Steam account disconnected.');
        this.loadPlatforms();
      },
    });
  }

  onEpicFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.bannerMessage.set('');
    this.libraryService.previewEpicImport(file).subscribe({
      next: (res) => {
        this.epicPreview.set(res.items);
        if (res.needsReviewCount > 0) {
          this.bannerType.set('warning');
          this.bannerMessage.set(
            `${res.needsReviewCount} Epic entries have fuzzy catalog matches. Review titles before confirming.`
          );
        }
      },
      error: (err) => {
        this.bannerType.set('error');
        this.bannerMessage.set(err?.error?.message || 'Could not parse Epic import file.');
      },
    });
    input.value = '';
  }

  removePreviewRow(index: number): void {
    const copy = [...this.epicPreview()];
    copy.splice(index, 1);
    this.epicPreview.set(copy);
  }

  confirmEpicImport(): void {
    const items = this.epicPreview();
    if (items.length === 0 || this.confirmingEpic()) return;

    this.confirmingEpic.set(true);
    this.libraryService
      .confirmEpicImport(
        items.map((i) => ({
          externalId: i.externalId,
          title: i.title,
          playtimeMinutes: i.playtimeMinutes,
          ownershipType: i.ownershipType,
          acquiredAt: i.acquiredAt,
          matchedGameId: i.matchStatus === 'matched_exact' ? i.matchedGameId : null,
        }))
      )
      .subscribe({
        next: (res) => {
          this.confirmingEpic.set(false);
          this.epicPreview.set([]);
          this.bannerType.set('success');
          this.bannerMessage.set(
            `Epic import complete: ${res.imported} imported, ${res.updated} updated.`
          );
          this.loadPlatforms();
        },
        error: (err) => {
          this.confirmingEpic.set(false);
          this.bannerType.set('error');
          this.bannerMessage.set(err?.error?.message || 'Epic import failed.');
        },
      });
  }
}
