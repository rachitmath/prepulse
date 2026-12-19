import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="nav-shell">
      <div class="nav-inner">
        <a routerLink="/dashboard" class="brand">
          <span class="brand-logo">AI</span>
          <div>
            <div class="brand-name">PrepPulse Studio</div>
            <div class="brand-sub">AI Mock Interview SaaS</div>
          </div>
        </a>

        <nav class="nav-links">
          <a routerLink="/dashboard" routerLinkActive="active" class="nav-link">
            Prep Series &amp; Studio
          </a>
          <a routerLink="/profile-setup" routerLinkActive="active" class="nav-link">
            Career Profile
          </a>
        </nav>

        <div class="nav-right">
          <span class="ai-pill" [class.gemini]="aiMode() === 'gemini'">
            <span class="dot"></span>
            {{ aiMode() === 'gemini' ? 'Gemini AI Live' : 'Smart Demo AI' }}
          </span>

          @if (auth.user(); as user) {
            <div class="user-chip">
              <span class="avatar">{{ user.fullName.charAt(0).toUpperCase() }}</span>
              <span class="user-name">{{ user.fullName }}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" (click)="auth.logout()">
              Sign out
            </button>
          }
        </div>
      </div>
    </header>
  `,
  styles: [
    `
      .nav-shell {
        position: sticky;
        top: 0;
        z-index: 40;
        background: rgba(9, 13, 22, 0.85);
        backdrop-filter: blur(16px);
        border-bottom: 1px solid var(--border-subtle);
      }
      .nav-inner {
        max-width: 1280px;
        margin: 0 auto;
        padding: 12px 24px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .brand-logo {
        width: 38px;
        height: 38px;
        border-radius: 11px;
        display: grid;
        place-items: center;
        font-weight: 800;
        font-size: 0.95rem;
        background: linear-gradient(135deg, var(--accent-primary), var(--accent-secondary));
        color: #fff;
        box-shadow: 0 8px 20px -6px rgba(99, 102, 241, 0.7);
      }
      .brand-name {
        font-weight: 700;
        font-size: 0.98rem;
        letter-spacing: -0.01em;
      }
      .brand-sub {
        font-size: 0.72rem;
        color: var(--text-secondary);
      }
      .nav-links {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .nav-link {
        padding: 7px 14px;
        border-radius: 9px;
        font-size: 0.88rem;
        font-weight: 500;
        color: var(--text-secondary);
        transition: all 0.15s ease;
      }
      .nav-link:hover,
      .nav-link.active {
        color: var(--text-primary);
        background: rgba(99, 102, 241, 0.14);
      }
      .nav-right {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .ai-pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 5px 11px;
        border-radius: 999px;
        font-size: 0.76rem;
        font-weight: 600;
        background: rgba(245, 158, 11, 0.12);
        border: 1px solid rgba(245, 158, 11, 0.32);
        color: #fcd34d;
      }
      .ai-pill.gemini {
        background: rgba(16, 185, 129, 0.12);
        border-color: rgba(16, 185, 129, 0.35);
        color: #6ee7b7;
      }
      .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: currentColor;
      }
      .user-chip {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 10px 4px 4px;
        border-radius: 999px;
        background: var(--bg-surface-elevated);
        border: 1px solid var(--border-subtle);
      }
      .avatar {
        width: 26px;
        height: 26px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        font-size: 0.78rem;
        font-weight: 700;
        background: rgba(99, 102, 241, 0.35);
        color: #e0e7ff;
      }
      .user-name {
        font-size: 0.84rem;
        font-weight: 500;
      }
      .btn-sm {
        padding: 7px 12px;
        font-size: 0.82rem;
      }
      @media (max-width: 760px) {
        .ai-pill,
        .user-name {
          display: none;
        }
      }
    `,
  ],
})
export class NavbarComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  readonly aiMode = signal<'gemini' | 'mock'>('mock');

  ngOnInit() {
    this.api.health().subscribe({
      next: (res) => this.aiMode.set(res.aiMode),
      error: () => {},
    });
  }
}
