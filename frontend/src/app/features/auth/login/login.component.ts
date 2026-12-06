import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'gv-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, MatIconModule],
  template: `
    <div class="auth-page">
      <div class="auth-card gv-card">
        <div class="auth-head">
          <div class="logo">
            <mat-icon>sports_esports</mat-icon>
          </div>
          <h1 class="font-display">Sign in to GameVault</h1>
          <p>Unify your Steam and Epic libraries with real analytics</p>
        </div>

        @if (errorMessage()) {
          <div class="alert-banner alert-error">
            <mat-icon>error_outline</mat-icon>
            <span>{{ errorMessage() }}</span>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" class="auth-form">
          <div class="field">
            <label class="gv-label" for="login-email">Email Address</label>
            <input
              id="login-email"
              type="email"
              class="gv-input"
              formControlName="email"
              placeholder="gamer@example.com"
            />
          </div>

          <div class="field">
            <label class="gv-label" for="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              class="gv-input"
              formControlName="password"
              placeholder="••••••••"
            />
          </div>

          <button type="submit" class="gv-btn gv-btn-primary submit-btn" [disabled]="loading() || form.invalid">
            @if (loading()) {
              <span>Signing in...</span>
            } @else {
              <span>Sign In</span>
            }
          </button>
        </form>

        <div class="auth-foot">
          New to GameVault?
          <a routerLink="/register">Create an account</a>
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
        box-shadow: 0 8px 24px rgba(139, 92, 246, 0.35);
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
          &:hover {
            text-decoration: underline;
          }
        }
      }
    `,
  ],
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly errorMessage = signal('');

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  submit(): void {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set('');

    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message || 'Unable to sign in. Verify your credentials.');
      },
    });
  }
}
