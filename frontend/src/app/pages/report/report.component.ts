import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NavbarComponent } from '../../shared/navbar/navbar.component';
import { ApiService } from '../../core/services/api.service';
import { InterviewSession } from '../../core/models/api.models';

@Component({
  selector: 'app-report',
  standalone: true,
  imports: [DatePipe, RouterLink, NavbarComponent],
  template: `
    <app-navbar />

    <main class="report-shell">
      @if (loading()) {
        <div class="card loading-box">Generating your AI interview evaluation...</div>
      } @else if (error()) {
        <div class="error-banner">{{ error() }}</div>
      } @else if (session(); as sess) {
        <section class="card hero-report">
          <div class="score-ring-wrap">
            <svg viewBox="0 0 120 120" class="score-ring">
              <circle cx="60" cy="60" r="52" class="ring-bg" />
              <circle
                cx="60"
                cy="60"
                r="52"
                class="ring-fg"
                [attr.stroke-dasharray]="326.7"
                [attr.stroke-dashoffset]="ringOffset()"
              />
            </svg>
            <div class="ring-center">
              <div class="score-num">{{ sess.overallScore ?? 0 }}</div>
              <div class="score-cap">/ 100</div>
            </div>
          </div>

          <div class="hero-copy">
            <div class="meta-badges">
              <span class="badge">{{ readinessLabel() }}</span>
              <span class="meta-pill">{{ sess.jobProfile.title }}</span>
              <span class="meta-pill">
                Level: {{ sess.startingDifficulty || 'Intermediate' }}
                @if (sess.currentDifficulty && sess.currentDifficulty !== sess.startingDifficulty) {
                  → {{ sess.currentDifficulty }}
                }
              </span>
              @if (sess.averageConfidence !== null && sess.averageConfidence !== undefined) {
                <span class="meta-pill">Confidence: {{ sess.averageConfidence }}%</span>
              }
              <span class="meta-pill">Duration: {{ formatDuration(sess.durationSeconds) }}</span>
              @if (sess.completedAt) {
                <span class="meta-pill">{{ sess.completedAt | date: 'medium' }}</span>
              }
            </div>
            <h1>Your AI Interview Report</h1>
            <p class="summary-text">{{ sess.summaryFeedback }}</p>

            <div class="hero-actions">
              <a routerLink="/dashboard" class="btn btn-primary">Practice Another Interview</a>
            </div>
          </div>
        </section>

        @if (sess.categoryScores; as cats) {
          <section class="card breakdown-card">
            <h2>Score Breakdown</h2>
            <div class="bars-grid">
              <div class="bar-item">
                <div class="bar-head">
                  <span>{{ domainDepthLabel() }}</span>
                  <strong>{{ cats.technicalDepth }}%</strong>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" [style.width.%]="cats.technicalDepth"></div>
                </div>
              </div>

              <div class="bar-item">
                <div class="bar-head">
                  <span>Communication</span>
                  <strong>{{ cats.communication }}%</strong>
                </div>
                <div class="bar-track">
                  <div class="bar-fill emerald" [style.width.%]="cats.communication"></div>
                </div>
              </div>

              <div class="bar-item">
                <div class="bar-head">
                  <span>Problem Solving</span>
                  <strong>{{ cats.problemSolving }}%</strong>
                </div>
                <div class="bar-track">
                  <div class="bar-fill violet" [style.width.%]="cats.problemSolving"></div>
                </div>
              </div>

              <div class="bar-item">
                <div class="bar-head">
                  <span>Role Fit</span>
                  <strong>{{ cats.roleFit }}%</strong>
                </div>
                <div class="bar-track">
                  <div class="bar-fill amber" [style.width.%]="cats.roleFit"></div>
                </div>
              </div>
            </div>
          </section>
        }

        <section class="two-col">
          <!-- TOPICS TO PREPARE -->
          <div class="card topics-card">
            <div class="section-head">
              <h2>Topics You Should Prepare</h2>
              <span class="sub-hint">Prioritized from your answers & role requirements</span>
            </div>

            <div class="topics-list">
              @for (item of sess.topicsToPrepare || []; track item.topic) {
                <div class="topic-card">
                  <div class="topic-top">
                    <div class="topic-title">{{ item.topic }}</div>
                    <span class="prio-pill" [class]="item.priority">
                      {{ item.priority.toUpperCase() }} PRIORITY
                    </span>
                  </div>
                  <p class="topic-reason">{{ item.reason }}</p>
                  <div class="action-plan">
                    <strong>Action Plan:</strong> {{ item.actionPlan }}
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- STRENGTHS -->
          <div class="card strengths-card">
            <h2>Key Strengths Observed</h2>
            <ul class="strength-list">
              @for (strength of sess.strengths || []; track strength) {
                <li>{{ strength }}</li>
              }
            </ul>

            <div class="context-box">
              <div class="context-title">Session Context</div>
              <div class="context-row">
                <span>Camera Video:</span>
                <strong>{{ sess.cameraEnabled ? 'Enabled' : 'Off' }}</strong>
              </div>
              <div class="context-row">
                <span>Screen Share:</span>
                <strong>{{ sess.screenShareEnabled ? 'Enabled' : 'Off' }}</strong>
              </div>
              <div class="context-row">
                <span>Difficulty Progression:</span>
                <strong>
                  {{ sess.startingDifficulty || 'Intermediate' }} →
                  {{ sess.currentDifficulty || 'Intermediate' }}
                </strong>
              </div>
              <div class="context-row">
                <span>Average Confidence:</span>
                <strong>
                  {{
                    sess.averageConfidence !== null && sess.averageConfidence !== undefined
                      ? sess.averageConfidence + '%'
                      : 'N/A'
                  }}
                </strong>
              </div>
              <div class="context-row">
                <span>Resume Attached:</span>
                <strong>{{ sess.resume?.fileName || 'None' }}</strong>
              </div>
            </div>
          </div>
        </section>

        <!-- FULL TRANSCRIPT -->
        <section class="card transcript-card">
          <h2>Interview Q&A Transcript</h2>
          <div class="qa-list">
            @for (msg of sess.messages || []; track msg.id) {
              <div class="qa-item" [class.ai]="msg.role === 'ai'" [class.candidate]="msg.role === 'candidate'">
                <div class="qa-head">
                  <span>
                    {{ msg.role === 'ai' ? 'AI Interviewer' : 'Your Response' }}
                    @if (msg.questionTopic) {
                      • {{ msg.questionTopic }}
                    }
                    @if (msg.questionDifficulty) {
                      • {{ msg.questionDifficulty }}
                    }
                  </span>
                  @if (msg.answerScore !== null && msg.answerScore !== undefined) {
                    <span class="qa-score">
                      {{ msg.answerScore }}/100
                      @if (msg.confidenceScore !== null && msg.confidenceScore !== undefined) {
                        • {{ msg.confidenceScore }}% confidence
                      }
                    </span>
                  }
                </div>
                <p class="qa-text">{{ msg.content }}</p>
                @if (msg.evaluationNote) {
                  <div class="qa-note">Coaching note: {{ msg.evaluationNote }}</div>
                }
              </div>
            }
          </div>
        </section>
      }
    </main>
  `,
  styles: [
    `
      .report-shell {
        max-width: 1180px;
        margin: 0 auto;
        padding: 28px 24px 64px;
        display: grid;
        gap: 22px;
      }
      .loading-box {
        padding: 48px;
        text-align: center;
        color: var(--text-secondary);
      }
      .hero-report {
        padding: 28px;
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 28px;
        align-items: center;
      }
      .score-ring-wrap {
        position: relative;
        width: 152px;
        height: 152px;
      }
      .score-ring {
        width: 100%;
        height: 100%;
        transform: rotate(-90deg);
      }
      .ring-bg {
        fill: none;
        stroke: rgba(148, 163, 184, 0.16);
        stroke-width: 10;
      }
      .ring-fg {
        fill: none;
        stroke: #6366f1;
        stroke-width: 10;
        stroke-linecap: round;
        transition: stroke-dashoffset 0.6s ease;
      }
      .ring-center {
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        text-align: center;
      }
      .score-num {
        font-size: 2.3rem;
        font-weight: 800;
        line-height: 1;
      }
      .score-cap {
        font-size: 0.78rem;
        color: var(--text-secondary);
        margin-top: 4px;
      }
      .meta-badges {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .meta-pill {
        font-size: 0.78rem;
        color: var(--text-secondary);
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(9, 13, 22, 0.7);
        border: 1px solid var(--border-subtle);
      }
      .hero-copy h1 {
        margin: 12px 0 8px;
        font-size: 1.75rem;
      }
      .summary-text {
        margin: 0 0 18px;
        color: var(--text-secondary);
        line-height: 1.65;
      }
      .breakdown-card,
      .topics-card,
      .strengths-card,
      .transcript-card {
        padding: 22px;
        display: grid;
        gap: 16px;
      }
      .breakdown-card h2,
      .topics-card h2,
      .strengths-card h2,
      .transcript-card h2 {
        margin: 0;
        font-size: 1.15rem;
      }
      .bars-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
      }
      .bar-item {
        display: grid;
        gap: 7px;
      }
      .bar-head {
        display: flex;
        justify-content: space-between;
        font-size: 0.88rem;
      }
      .bar-track {
        height: 10px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.14);
        overflow: hidden;
      }
      .bar-fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, #6366f1, #818cf8);
      }
      .bar-fill.emerald {
        background: linear-gradient(90deg, #10b981, #34d399);
      }
      .bar-fill.violet {
        background: linear-gradient(90deg, #8b5cf6, #a78bfa);
      }
      .bar-fill.amber {
        background: linear-gradient(90deg, #f59e0b, #fbbf24);
      }
      .two-col {
        display: grid;
        grid-template-columns: 1.3fr 0.7fr;
        gap: 20px;
        align-items: start;
      }
      .section-head {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 12px;
        flex-wrap: wrap;
      }
      .sub-hint {
        font-size: 0.8rem;
        color: var(--text-secondary);
      }
      .topics-list,
      .qa-list {
        display: grid;
        gap: 12px;
      }
      .topic-card {
        padding: 15px 16px;
        border-radius: 13px;
        background: rgba(9, 13, 22, 0.68);
        border: 1px solid var(--border-subtle);
        display: grid;
        gap: 8px;
      }
      .topic-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }
      .topic-title {
        font-weight: 700;
        font-size: 0.98rem;
      }
      .prio-pill {
        font-size: 0.7rem;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 999px;
      }
      .prio-pill.high {
        background: rgba(244, 63, 94, 0.16);
        color: #fda4af;
      }
      .prio-pill.medium {
        background: rgba(245, 158, 11, 0.16);
        color: #fcd34d;
      }
      .prio-pill.low {
        background: rgba(16, 185, 129, 0.16);
        color: #6ee7b7;
      }
      .topic-reason {
        margin: 0;
        font-size: 0.86rem;
        color: var(--text-secondary);
        line-height: 1.5;
      }
      .action-plan {
        padding: 9px 11px;
        border-radius: 9px;
        background: rgba(99, 102, 241, 0.1);
        font-size: 0.84rem;
        line-height: 1.45;
        color: #e0e7ff;
      }
      .strength-list {
        margin: 0;
        padding-left: 18px;
        display: grid;
        gap: 10px;
        color: var(--text-secondary);
        font-size: 0.9rem;
        line-height: 1.5;
      }
      .context-box {
        padding: 14px;
        border-radius: 12px;
        background: rgba(9, 13, 22, 0.65);
        border: 1px solid var(--border-subtle);
        display: grid;
        gap: 8px;
      }
      .context-title {
        font-size: 0.82rem;
        font-weight: 700;
        color: #a5b4fc;
      }
      .context-row {
        display: flex;
        justify-content: space-between;
        font-size: 0.84rem;
        color: var(--text-secondary);
      }
      .qa-item {
        padding: 14px 16px;
        border-radius: 12px;
        border: 1px solid var(--border-subtle);
        background: rgba(9, 13, 22, 0.6);
        display: grid;
        gap: 6px;
      }
      .qa-item.ai {
        border-left: 3px solid #6366f1;
      }
      .qa-item.candidate {
        border-left: 3px solid #10b981;
      }
      .qa-head {
        display: flex;
        justify-content: space-between;
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--text-secondary);
      }
      .qa-score {
        color: #6ee7b7;
      }
      .qa-text {
        margin: 0;
        font-size: 0.92rem;
        line-height: 1.55;
      }
      .qa-note {
        font-size: 0.8rem;
        color: #a5b4fc;
      }
      @media (max-width: 900px) {
        .hero-report,
        .two-col,
        .bars-grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class ReportComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);

  readonly session = signal<InterviewSession | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly ringOffset = computed(() => {
    const score = this.session()?.overallScore ?? 0;
    const circumference = 326.7;
    return circumference - (circumference * Math.max(0, Math.min(100, score))) / 100;
  });

  readonly readinessLabel = computed(() => {
    const score = this.session()?.overallScore ?? 0;
    if (score >= 80) return 'Interview Ready';
    if (score >= 65) return 'Strong Contender';
    return 'Needs Focused Prep';
  });

  readonly domainDepthLabel = computed(() => {
    const cat = this.session()?.jobProfile?.category?.toLowerCase() || '';
    const techCats = new Set([
      'engineering',
      'backend',
      'frontend',
      'architecture',
      'ai & ml',
      'infrastructure',
      'data',
      'it',
      'software',
      'devops',
      'cybersecurity',
    ]);
    return techCats.has(cat) ? 'Technical Depth' : 'Domain Expertise';
  });

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.loading.set(false);
      this.error.set('Missing interview session ID.');
      return;
    }

    this.api.getInterview(id).subscribe({
      next: (sess) => {
        if (sess.status !== 'completed') {
          this.api.finishInterview(sess.id, sess.durationSeconds || 0).subscribe({
            next: (completed) => {
              this.session.set(completed);
              this.loading.set(false);
            },
            error: (err) => {
              this.loading.set(false);
              this.error.set(err?.error?.message || 'Failed to generate report.');
            },
          });
        } else {
          this.session.set(sess);
          this.loading.set(false);
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message || 'Could not load interview report.');
      },
    });
  }

  formatDuration(seconds: number): string {
    const mins = Math.floor((seconds || 0) / 60);
    const secs = (seconds || 0) % 60;
    return `${mins}m ${secs}s`;
  }
}
