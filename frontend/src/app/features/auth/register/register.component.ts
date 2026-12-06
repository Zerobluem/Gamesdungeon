import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'gv-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, MatIconModule],
  template: `
    <div class="auth-page">
      <div class="auth-card gv-card">
        <div class="auth-head">
          <div class="logo">
            <mat-icon>sports_esports</mat-icon>
          </div>
          <h1 class="font-display">Create Your GameVault</h1>
          <p>Start organizing your cross-platform PC gaming library</p>
        </div>

        @if (errorMessage()) {
          <div class="alert-banner alert-error">
            <mat-icon>error_outline</mat-icon>
            <span>{{ errorMessage() }}</span>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" class="auth-form">
          <div class="field">
            <label class="gv-label" for="reg-username">Username</label>
            <input
              id="reg-username"
              type="text"
              class="gv-input"
              formControlName="username"
              placeholder="player_one"
            />
          </div>

          <div class="field">
            <label class="gv-label" for="reg-email">Email Address</label>
            <input
              id="reg-email"
              type="email"
              class="gv-input"
              formControlName="email"
              placeholder="gamer@example.com"
            />
          </div>

          <div class="field">
            <label class="gv-label" for="reg-password">Password (min 8 chars)</label>
            <input
              id="reg-password"
              type="password"
              class="gv-input"
              formControlName="password"
              placeholder="Create a strong password"
            />
          </div>

          <button type="submit" class="gv-btn gv-btn-primary submit-btn" [disabled]="loading() || form.invalid">
            @if (loading()) {
              <span>Creating account...</span>
            } @else {
              <span>Create Account</span>
            }
          </button>
        </form>

        <div class="auth-foot">
          Already have an account?
          <a routerLink="/login">Sign in</a>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .auth-page {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background:
          radial-gradient(circle at 20% 20%, rgba(139, 92, 246, 0.14), transparent 45%),
          radial-gradient(circle at 80% 80%, rgba(6, 182, 212, 0.12), transparent 45%),
          #090b10;
      }
      .auth-card {
        width: 100%;
        max-width: 420px;
        padding: 32px;
      }
      .auth-head {
        text-align: center;
        margin-bottom: 24px;
        h1 {
          margin: 14px 0 6px;
          font-size: 1.5rem;
        }
        p {
          margin: 0;
          color: #94a3b8;
          font-size: 0.88rem;
        }
      }
      .logo {
        width: 48px;
        height: 48px;
        margin: 0 auto;
        border-radius: 12px;
        background: linear-gradient(135deg, #8b5cf6, #06b6d4);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
      }
      .auth-form {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .submit-btn {
        width: 100%;
        margin-top: 6px;
        padding: 11px 16px;
      }
      .auth-foot {
        margin-top: 20px;
        text-align: center;
        font-size: 0.86rem;
        color: #94a3b8;
        a {
          color: #a78bfa;
          font-weight: 600;
          margin-left: 4px;
        }
      }
    `,
  ],
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly errorMessage = signal('');

  readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(30)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  submit(): void {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set('');

    this.auth.register(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message || 'Registration failed.');
      },
    });
  }
}
