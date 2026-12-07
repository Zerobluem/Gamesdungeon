import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { UserService } from '../../core/services/user.service';

@Component({
  selector: 'gv-settings',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="page-header">
      <div>
        <h1>Account Settings</h1>
        <p>Manage profile details, preferred valuation currency, and privacy preferences.</p>
      </div>
    </div>

    @if (message()) {
      <div class="alert-banner alert-success">{{ message() }}</div>
    }
    @if (error()) {
      <div class="alert-banner alert-error">{{ error() }}</div>
    }

    <div class="settings-grid">
      <section class="gv-card">
        <h2>Profile & Preferences</h2>
        <form [formGroup]="form" (ngSubmit)="save()" class="settings-form">
          <div>
            <label class="gv-label">Username</label>
            <input class="gv-input" formControlName="username" />
          </div>
          <div>
            <label class="gv-label">Avatar URL (https://)</label>
            <input class="gv-input" formControlName="avatarUrl" placeholder="https://..." />
          </div>
          <div>
            <label class="gv-label">Preferred Currency</label>
            <select class="gv-select" formControlName="preferredCurrency">
              <option value="USD">USD — US Dollar</option>
              <option value="EUR">EUR — Euro</option>
              <option value="GBP">GBP — British Pound</option>
              <option value="CAD">CAD — Canadian Dollar</option>
              <option value="AUD">AUD — Australian Dollar</option>
              <option value="JPY">JPY — Japanese Yen</option>
              <option value="TND">TND — Tunisian Dinar (fallback to USD when ECB unavailable)</option>
            </select>
          </div>
          <div>
            <label class="gv-label">Profile Visibility</label>
            <select class="gv-select" formControlName="profileVisibility">
              <option value="private">Private</option>
              <option value="public">Public</option>
            </select>
          </div>

          <button type="submit" class="gv-btn gv-btn-primary" [disabled]="form.invalid || saving()">
            {{ saving() ? 'Saving...' : 'Save Changes' }}
          </button>
        </form>
      </section>

      <section class="gv-card">
        <h2>Change Password</h2>
        @if (passwordMessage()) {
          <div class="alert-banner alert-success">{{ passwordMessage() }}</div>
        }
        @if (passwordError()) {
          <div class="alert-banner alert-error">{{ passwordError() }}</div>
        }
        <form [formGroup]="passwordForm" (ngSubmit)="changePassword()" class="settings-form">
          <div>
            <label class="gv-label">Current Password</label>
            <input type="password" class="gv-input" formControlName="currentPassword" />
          </div>
          <div>
            <label class="gv-label">New Password (min 8 chars)</label>
            <input type="password" class="gv-input" formControlName="newPassword" />
          </div>
          <div>
            <label class="gv-label">Confirm New Password</label>
            <input type="password" class="gv-input" formControlName="confirmPassword" />
          </div>
          @if (passwordForm.errors?.['mismatch'] && passwordForm.get('confirmPassword')?.touched) {
            <div class="alert-banner alert-error">The new passwords do not match.</div>
          }
          <button
            type="submit"
            class="gv-btn gv-btn-secondary"
            [disabled]="passwordForm.invalid || savingPassword()"
          >
            {{ savingPassword() ? 'Updating...' : 'Update Password' }}
          </button>
        </form>
      </section>

      <section class="gv-card danger-zone">
        <h2>Danger Zone</h2>
        <p class="muted">
          Permanently delete your GameVault account, linked platform metadata, library records, and wishlist.
        </p>
        @if (!confirmDelete()) {
          <button type="button" class="gv-btn gv-btn-danger" (click)="confirmDelete.set(true)">
            Delete My Account
          </button>
        } @else {
          <div style="display: flex; gap: 10px;">
            <button type="button" class="gv-btn gv-btn-danger" (click)="deleteAccount()">
              Confirm Permanent Deletion
            </button>
            <button type="button" class="gv-btn gv-btn-ghost" (click)="confirmDelete.set(false)">
              Cancel
            </button>
          </div>
        }
      </section>
    </div>
  `,
  styles: [
    `
      .settings-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
        gap: 18px;
      }
      .settings-form {
        display: flex;
        flex-direction: column;
        gap: 14px;
        margin-top: 14px;
      }
      .danger-zone {
        border-color: rgba(239, 68, 68, 0.3);
        height: fit-content;
      }
      .muted {
        color: #94a3b8;
        font-size: 0.88rem;
      }
    `,
  ],
})
export class SettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly userService = inject(UserService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly saving = signal(false);
  readonly confirmDelete = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly savingPassword = signal(false);
  readonly passwordMessage = signal('');
  readonly passwordError = signal('');

  readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3)]],
    avatarUrl: [''],
    preferredCurrency: ['USD'],
    profileVisibility: ['private' as 'private' | 'public'],
  });

  readonly passwordForm = this.fb.nonNullable.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
    },
    {
      validators: (group) =>
        group.get('newPassword')?.value === group.get('confirmPassword')?.value
          ? null
          : { mismatch: true },
    }
  );

  ngOnInit(): void {
    const user = this.auth.currentUser();
    if (user) {
      this.form.patchValue({
        username: user.username,
        avatarUrl: user.avatarUrl || '',
        preferredCurrency: user.preferredCurrency,
        profileVisibility: user.profileVisibility,
      });
    }
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.message.set('');
    this.error.set('');

    const raw = this.form.getRawValue();
    this.userService
      .updateProfile({
        username: raw.username,
        avatarUrl: raw.avatarUrl || null,
        preferredCurrency: raw.preferredCurrency,
        profileVisibility: raw.profileVisibility,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.message.set('Settings saved successfully.');
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(err?.error?.message || 'Failed to update settings.');
        },
      });
  }

  deleteAccount(): void {
    this.userService.deleteAccount().subscribe({
      next: () => void this.router.navigate(['/register']),
      error: (err) => this.error.set(err?.error?.message || 'Account deletion failed.'),
    });
  }

  changePassword(): void {
    if (this.passwordForm.invalid || this.savingPassword()) return;
    this.savingPassword.set(true);
    this.passwordMessage.set('');
    this.passwordError.set('');

    const raw = this.passwordForm.getRawValue();
    this.userService
      .changePassword({ currentPassword: raw.currentPassword, newPassword: raw.newPassword })
      .subscribe({
        next: () => {
          this.savingPassword.set(false);
          this.passwordMessage.set('Password updated. Existing sessions stay signed in.');
          this.passwordForm.reset();
        },
        error: (err) => {
          this.savingPassword.set(false);
          this.passwordError.set(err?.error?.message || 'Could not update the password.');
        },
      });
  }
}
