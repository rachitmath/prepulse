import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="auth-page">
      <section class="hero-panel">
        <span class="badge">AI-Powered Video & Screen Interview Prep</span>
        <h1>Ace your next technical interview with a live AI interviewer.</h1>
        <p class="hero-sub">
          Upload your resume, choose your target job profile, share your camera and screen,
          and receive an instant readiness score with personalized study topics.
        </p>

        <div class="feature-grid">
          <div class="feature-item">
            <div class="feature-title">1. Resume-Aware Questions</div>
            <div class="feature-desc">PDF, DOCX, or TXT parsing tailored to your background.</div>
          </div>
          <div class="feature-item">
            <div class="feature-title">2. Video + Screen Share Room</div>
            <div class="feature-desc">Voice Q&A while sharing live code, architecture, or slides.</div>
          </div>
          <div class="feature-item">
            <div class="feature-title">3. Score & Study Roadmap</div>
            <div class="feature-desc">Category breakdown and prioritized topics to prepare next.</div>
          </div>
        </div>
      </section>

      <section class="card auth-card">
        <div class="tab-row">
          <button
            type="button"
            class="tab-btn"
            [class.active]="mode() === 'login'"
            (click)="switchMode('login')"
          >
            Sign In
          </button>
          <button
            type="button"
            class="tab-btn"
            [class.active]="mode() === 'register'"
            (click)="switchMode('register')"
          >
            Create Account
          </button>
        </div>

        @if (error()) {
          <div class="error-banner">{{ error() }}</div>
        }

        <form (ngSubmit)="submit()" class="auth-form">
          @if (mode() === 'register') {
            <label class="field">
              <span>Full Name</span>
              <input
                type="text"
                class="input-field"
                name="fullName"
                [(ngModel)]="fullName"
                placeholder="Alex Mercer"
                required
              />
            </label>

            <label class="field">
              <span>Target Role (optional)</span>
              <input
                type="text"
                class="input-field"
                name="targetRole"
                [(ngModel)]="targetRole"
                placeholder="Full-Stack Engineer"
              />
            </label>
          }

          <label class="field">
            <span>Email Address</span>
            <input
              type="email"
              class="input-field"
              name="email"
              [(ngModel)]="email"
              placeholder="alex@example.com"
              required
            />
          </label>

          <label class="field">
            <span>Password</span>
            <input
              type="password"
              class="input-field"
              name="password"
              [(ngModel)]="password"
              placeholder="Minimum 6 characters"
              required
            />
          </label>

          <button type="submit" class="btn btn-primary submit-btn" [disabled]="loading()">
            {{
              loading()
                ? 'Please wait...'
                : mode() === 'login'
                  ? 'Sign In to Studio'
                  : 'Create Free Account'
            }}
          </button>
        </form>

        <div class="divider"><span>or</span></div>

        <button
          type="button"
          class="btn btn-secondary demo-btn"
          [disabled]="loading()"
          (click)="quickDemoLogin()"
        >
          Launch Quick Demo Account
        </button>
      </section>
    </div>
  `,
  styles: [
    `
      .auth-page {
        min-height: 100vh;
        max-width: 1180px;
        margin: 0 auto;
        padding: 40px 24px;
        display: grid;
        grid-template-columns: 1.15fr 0.85fr;
        gap: 48px;
        align-items: center;
      }
      .hero-panel h1 {
        font-size: clamp(2rem, 3.8vw, 3.1rem);
        line-height: 1.12;
        margin: 18px 0 16px;
        letter-spacing: -0.03em;
      }
      .hero-sub {
        font-size: 1.05rem;
        line-height: 1.65;
        color: var(--text-secondary);
        max-width: 560px;
        margin-bottom: 30px;
      }
      .feature-grid {
        display: grid;
        gap: 14px;
      }
      .feature-item {
        padding: 14px 18px;
        border-radius: 14px;
        background: rgba(17, 24, 39, 0.65);
        border: 1px solid var(--border-subtle);
      }
      .feature-title {
        font-weight: 700;
        font-size: 0.95rem;
        margin-bottom: 4px;
      }
      .feature-desc {
        color: var(--text-secondary);
        font-size: 0.86rem;
      }
      .auth-card {
        padding: 28px;
        display: grid;
        gap: 18px;
      }
      .tab-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        padding: 5px;
        border-radius: 12px;
        background: rgba(9, 13, 22, 0.85);
        border: 1px solid var(--border-subtle);
      }
      .tab-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        padding: 10px;
        border-radius: 9px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .tab-btn.active {
        background: linear-gradient(135deg, var(--accent-primary), var(--accent-secondary));
        color: #fff;
      }
      .auth-form {
        display: grid;
        gap: 14px;
      }
      .field {
        display: grid;
        gap: 6px;
        font-size: 0.84rem;
        color: var(--text-secondary);
        font-weight: 500;
      }
      .submit-btn,
      .demo-btn {
        width: 100%;
        padding: 12px;
      }
      .divider {
        display: flex;
        align-items: center;
        gap: 12px;
        color: var(--text-muted);
        font-size: 0.8rem;
      }
      .divider::before,
      .divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--border-subtle);
      }
      @media (max-width: 900px) {
        .auth-page {
          grid-template-columns: 1fr;
          gap: 28px;
        }
      }
    `,
  ],
})
export class AuthComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly mode = signal<'login' | 'register'>('login');
  readonly loading = signal(false);
  readonly error = signal('');

  fullName = '';
  targetRole = '';
  email = '';
  password = '';

  constructor() {
    if (this.auth.isAuthenticated()) {
      void this.router.navigate(['/dashboard']);
    }
  }

  switchMode(next: 'login' | 'register') {
    this.mode.set(next);
    this.error.set('');
  }

  submit() {
    this.error.set('');
    if (!this.email.trim() || this.password.length < 6) {
      this.error.set('Enter a valid email and a password of at least 6 characters.');
      return;
    }

    this.loading.set(true);
    const req$ =
      this.mode() === 'login'
        ? this.auth.login(this.email.trim(), this.password)
        : this.auth.register({
            fullName: this.fullName.trim() || 'Candidate',
            email: this.email.trim(),
            password: this.password,
            targetRole: this.targetRole.trim() || undefined,
          });

    req$.subscribe({
      next: (res) => {
        this.loading.set(false);
        void this.router.navigate([
          res.user.profileCompleted ? '/dashboard' : '/profile-setup',
        ]);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message || 'Authentication failed. Check your details.');
      },
    });
  }

  quickDemoLogin() {
    this.error.set('');
    this.loading.set(true);
    const demoEmail = 'demo@preppulse.ai';
    const demoPass = 'DemoPass123!';

    this.auth.login(demoEmail, demoPass).subscribe({
      next: (res) => {
        this.loading.set(false);
        void this.router.navigate([
          res.user.profileCompleted ? '/dashboard' : '/profile-setup',
        ]);
      },
      error: () => {
        this.auth
          .register({
            fullName: 'Demo Candidate',
            email: demoEmail,
            password: demoPass,
            targetRole: 'Full-Stack Engineer',
          })
          .subscribe({
            next: (res) => {
              this.loading.set(false);
              void this.router.navigate([
                res.user.profileCompleted ? '/dashboard' : '/profile-setup',
              ]);
            },
            error: (err) => {
              this.loading.set(false);
              this.error.set(err?.error?.message || 'Could not start demo session.');
            },
          });
      },
    });
  }
}
