import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NavbarComponent } from '../../shared/navbar/navbar.component';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import {
  JobProfile,
  Resume,
  SkillGapAnalysis,
  StartingDifficultyLevel,
} from '../../core/models/api.models';

const FUNDAMENTAL_TOPICS = [
  'Data Structures & Algorithms',
  'System Design',
  'Databases & SQL',
  'Python',
  'Cloud & Docker',
  'Behavioral & Leadership',
];

@Component({
  selector: 'app-profile-setup',
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, NavbarComponent],
  template: `
    <app-navbar />

    <main class="setup-shell">
      <header class="setup-head">
        <div>
          <span class="badge">Step {{ step() }} of 3 • Career Profile & Prep Roadmap</span>
          <h1>Build Your Personalized Interview Series</h1>
          <p class="sub">
            Tell us your current background and target role. We will compare your resume against your
            goal, highlight skill gaps, and create a multi-round prep series.
          </p>
        </div>

        @if (auth.user()?.profileCompleted) {
          <a routerLink="/dashboard" class="btn btn-secondary">← Back to Prep Series</a>
        }
      </header>

      <div class="stepper">
        <button type="button" class="step-pill" [class.active]="step() === 1" (click)="step.set(1)">
          1. Resume
        </button>
        <button
          type="button"
          class="step-pill"
          [class.active]="step() === 2"
          (click)="step.set(2)"
        >
          2. Current → Target Role
        </button>
        <button
          type="button"
          class="step-pill"
          [class.active]="step() === 3"
          [disabled]="!canProceedToGaps()"
          (click)="goToGapAnalysis()"
        >
          3. Skill Gaps & Series
        </button>
      </div>

      @if (error()) {
        <div class="error-banner">{{ error() }}</div>
      }

      <!-- STEP 1: RESUME UPLOAD -->
      @if (step() === 1) {
        <section class="card wizard-card">
          <div class="card-top">
            <div>
              <h2>Upload Your Current Resume</h2>
              <p class="hint">
                We scan your resume to detect transferable strengths and identify what you still need
                for your target role.
              </p>
            </div>
            <div class="mini-tabs">
              <button
                type="button"
                class="mini-tab"
                [class.active]="resumeMode() === 'file'"
                (click)="resumeMode.set('file')"
              >
                Upload File
              </button>
              <button
                type="button"
                class="mini-tab"
                [class.active]="resumeMode() === 'paste'"
                (click)="resumeMode.set('paste')"
              >
                Paste Text
              </button>
            </div>
          </div>

          @if (resumeMode() === 'file') {
            <label
              class="dropzone"
              [class.dragging]="dragging()"
              (dragover)="onDragOver($event)"
              (dragleave)="dragging.set(false)"
              (drop)="onDrop($event)"
            >
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                (change)="onFileSelected($event)"
                hidden
              />
              <div class="drop-icon">📄</div>
              <div class="drop-title">
                {{ uploading() ? 'Analyzing resume...' : 'Drop PDF, DOCX, or TXT resume here' }}
              </div>
              <div class="drop-sub">or click to browse (max 5 MB)</div>
            </label>
          } @else {
            <div class="stack-sm">
              <input
                type="text"
                class="input-field"
                [(ngModel)]="pasteTitle"
                placeholder="Resume title (e.g. Full-Stack Resume.txt)"
              />
              <textarea
                class="input-field"
                rows="5"
                [(ngModel)]="pasteText"
                placeholder="Paste your resume summary, projects, and skills..."
              ></textarea>
              <button
                type="button"
                class="btn btn-secondary"
                [disabled]="uploading() || pasteText.trim().length < 20"
                (click)="submitPastedResume()"
              >
                {{ uploading() ? 'Analyzing...' : 'Save & Analyze Resume' }}
              </button>
            </div>
          }

          @if (resumes().length > 0) {
            <div class="resume-list">
              @for (r of resumes(); track r.id) {
                <div
                  class="resume-item"
                  [class.selected]="selectedResumeId() === r.id"
                  (click)="selectedResumeId.set(r.id)"
                >
                  <div>
                    <div class="r-name">{{ r.fileName }}</div>
                    <div class="r-meta">
                      {{ r.parsedSummary.experienceLevel || 'Parsed' }} •
                      {{ r.createdAt | date: 'mediumDate' }}
                    </div>
                    @if (r.parsedSummary.skills.length) {
                      <div class="chips-row">
                        @for (s of r.parsedSummary.skills.slice(0, 6); track s) {
                          <span class="chip green">{{ s }}</span>
                        }
                      </div>
                    }
                  </div>
                  <span class="sel-pill">
                    {{ selectedResumeId() === r.id ? 'Primary Resume' : 'Use This' }}
                  </span>
                </div>
              }
            </div>
          }

          <div class="wizard-actions">
            <span class="hint">
              {{ selectedResumeId() ? 'Resume selected!' : 'Resume optional, but recommended for accurate gap detection.' }}
            </span>
            <button type="button" class="btn btn-primary" (click)="step.set(2)">
              Continue to Role Goals →
            </button>
          </div>
        </section>
      }

      <!-- STEP 2: CURRENT -> TARGET ROLE -->
      @if (step() === 2) {
        <section class="card wizard-card">
          <h2>Where Are You Now &amp; Where Do You Want to Go?</h2>

          <div class="form-grid-3">
            <label class="field">
              <span>Current Role / Background *</span>
              <input
                type="text"
                class="input-field"
                [(ngModel)]="currentRole"
                placeholder="e.g. Full-Stack Developer"
              />
            </label>

            <label class="field">
              <span>Years of Experience</span>
              <input
                type="number"
                min="0"
                max="50"
                class="input-field"
                [(ngModel)]="experienceYears"
              />
            </label>

            <label class="field">
              <span>Starting Interview Level</span>
              <select class="input-field" [(ngModel)]="preferredDifficulty">
                <option value="Beginner">Beginner (Foundations first)</option>
                <option value="Intermediate">Intermediate (Balanced)</option>
                <option value="Professional">Professional (Senior depth)</option>
              </select>
            </label>
          </div>

          <div class="target-header">
            <h3>Select Target Job Profile *</h3>
            <div class="cat-pills">
              @for (cat of categories(); track cat) {
                <button
                  type="button"
                  class="cat-pill"
                  [class.active]="selectedCategory() === cat"
                  (click)="selectedCategory.set(cat)"
                >
                  {{ cat }}
                </button>
              }
            </div>
          </div>

          <div class="profiles-grid">
            @for (profile of filteredProfiles(); track profile.id) {
              <button
                type="button"
                class="profile-tile"
                [class.selected]="selectedProfileId() === profile.id"
                (click)="selectedProfileId.set(profile.id)"
              >
                <div class="p-meta">
                  <span>{{ profile.category }}</span>
                  <span>{{ profile.level }}</span>
                </div>
                <div class="p-title">{{ profile.title }}</div>
                <div class="p-desc">{{ profile.description }}</div>
              </button>
            }
          </div>

          <div class="wizard-actions">
            <button type="button" class="btn btn-secondary" (click)="step.set(1)">
              ← Back
            </button>
            <button
              type="button"
              class="btn btn-primary"
              [disabled]="!canProceedToGaps() || analyzingGaps()"
              (click)="goToGapAnalysis()"
            >
              {{ analyzingGaps() ? 'Analyzing Skill Gaps...' : 'Analyze Skill Gaps →' }}
            </button>
          </div>
        </section>
      }

      <!-- STEP 3: SKILL GAP EVALUATION & SERIES GENERATION -->
      @if (step() === 3) {
        <section class="card wizard-card">
          <div class="card-top">
            <div>
              <h2>Your Skill-Gap Analysis &amp; Focus Areas</h2>
              <p class="hint">
                Transitioning from <strong>{{ currentRole }}</strong> →
                <strong>{{ selectedProfile()?.title }}</strong>
              </p>
            </div>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              [disabled]="analyzingGaps()"
              (click)="runGapAnalysis()"
            >
              {{ analyzingGaps() ? 'Re-analyzing...' : '↻ Re-run AI Gap Check' }}
            </button>
          </div>

          @if (analyzingGaps()) {
            <div class="loading-gaps">
              Comparing your resume against {{ selectedProfile()?.title }} requirements...
            </div>
          } @else {
            @if (gapAnalysis(); as gap) {
              <div class="gap-summary-box">
                <div class="gap-summary-text">{{ gap.gapSummary }}</div>
                @if (gap.transferableSkills.length) {
                  <div class="transfer-wrap">
                    <span class="mini-label">Transferable Strengths You Already Have:</span>
                    <div class="chips-row">
                      @for (skill of gap.transferableSkills; track skill) {
                        <span class="chip green">✓ {{ skill }}</span>
                      }
                    </div>
                  </div>
                }
              </div>

              <div class="sub-block">
                <h3>1. AI-Recommended Skill Gaps (click to include/exclude)</h3>
                <div class="gap-cards">
                  @for (rec of gap.recommendedImprovements; track rec.topic) {
                    <button
                      type="button"
                      class="gap-card"
                      [class.selected]="isAreaSelected(rec.topic)"
                      (click)="toggleImprovementArea(rec.topic)"
                    >
                      <div class="gap-card-top">
                        <span class="gap-topic">
                          {{ isAreaSelected(rec.topic) ? '☑' : '☐' }} {{ rec.topic }}
                        </span>
                        <span class="prio" [class]="rec.priority">{{ rec.priority.toUpperCase() }}</span>
                      </div>
                      <div class="gap-reason">{{ rec.reason }}</div>
                    </button>
                  }
                </div>
              </div>
            }

            <div class="sub-block">
              <h3>2. Core Fundamentals &amp; Custom Weak Areas</h3>
              <p class="hint">
                Pick any foundational topics (like DSA, System Design, Python, or SQL) you specifically
                want included in your interview series.
              </p>

              <div class="chips-row">
                @for (topic of fundamentalTopics; track topic) {
                  <button
                    type="button"
                    class="toggle-chip"
                    [class.selected]="isAreaSelected(topic)"
                    (click)="toggleImprovementArea(topic)"
                  >
                    {{ isAreaSelected(topic) ? '✓ ' : '+ ' }}{{ topic }}
                  </button>
                }
              </div>

              <div class="custom-topic-row">
                <input
                  type="text"
                  class="input-field"
                  [(ngModel)]="customTopicInput"
                  (keyup.enter)="addCustomTopic()"
                  placeholder="Add any custom topic (e.g. PyTorch, GraphQL, Dynamic Programming)"
                />
                <button type="button" class="btn btn-secondary" (click)="addCustomTopic()">
                  + Add Topic
                </button>
              </div>

              @if (selectedAreas().length) {
                <div class="selected-summary">
                  <span class="mini-label">Selected Focus Areas ({{ selectedAreas().length }}):</span>
                  <div class="chips-row">
                    @for (area of selectedAreas(); track area) {
                      <span class="chip indigo" (click)="toggleImprovementArea(area)">
                        {{ area }} ✕
                      </span>
                    }
                  </div>
                </div>
              }
            </div>
          }

          <div class="wizard-actions">
            <button type="button" class="btn btn-secondary" (click)="step.set(2)">
              ← Back
            </button>
            <button
              type="button"
              class="btn btn-primary"
              [disabled]="saving() || analyzingGaps() || selectedAreas().length === 0"
              (click)="saveAndBuildSeries()"
            >
              {{
                saving()
                  ? 'Building Your Interview Series...'
                  : 'Save Profile & Generate My Interview Series'
              }}
            </button>
          </div>
        </section>
      }
    </main>
  `,
  styles: [
    `
      .setup-shell {
        max-width: 1120px;
        margin: 0 auto;
        padding: 28px 24px 64px;
        display: grid;
        gap: 20px;
      }
      .setup-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: 16px;
        flex-wrap: wrap;
      }
      .setup-head h1 {
        margin: 10px 0 6px;
        font-size: clamp(1.5rem, 2.6vw, 2.1rem);
      }
      .sub,
      .hint {
        margin: 0;
        color: var(--text-secondary);
        font-size: 0.9rem;
        line-height: 1.5;
      }
      .stepper {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 10px;
      }
      .step-pill {
        padding: 11px 14px;
        border-radius: 11px;
        border: 1px solid var(--border-subtle);
        background: var(--bg-glass);
        color: var(--text-secondary);
        font-weight: 600;
        cursor: pointer;
      }
      .step-pill.active {
        border-color: var(--accent-primary);
        background: rgba(99, 102, 241, 0.18);
        color: #fff;
      }
      .wizard-card {
        padding: 24px;
        display: grid;
        gap: 18px;
      }
      .card-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 14px;
        flex-wrap: wrap;
      }
      .card-top h2,
      .wizard-card h2 {
        margin: 0 0 4px;
        font-size: 1.2rem;
      }
      .mini-tabs {
        display: flex;
        gap: 4px;
        padding: 3px;
        border-radius: 9px;
        background: rgba(9, 13, 22, 0.85);
        border: 1px solid var(--border-subtle);
      }
      .mini-tab {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        padding: 6px 11px;
        border-radius: 7px;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
      }
      .mini-tab.active {
        background: var(--accent-primary);
        color: #fff;
      }
      .dropzone {
        display: grid;
        place-items: center;
        gap: 6px;
        padding: 28px 16px;
        border-radius: 14px;
        border: 1.5px dashed rgba(99, 102, 241, 0.45);
        background: rgba(99, 102, 241, 0.06);
        cursor: pointer;
      }
      .dropzone.dragging {
        background: rgba(99, 102, 241, 0.14);
      }
      .drop-icon {
        font-size: 1.8rem;
      }
      .drop-title {
        font-weight: 600;
      }
      .drop-sub {
        font-size: 0.8rem;
        color: var(--text-secondary);
      }
      .stack-sm {
        display: grid;
        gap: 10px;
      }
      .resume-list {
        display: grid;
        gap: 10px;
      }
      .resume-item {
        padding: 13px 16px;
        border-radius: 12px;
        border: 1px solid var(--border-subtle);
        background: rgba(9, 13, 22, 0.65);
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        cursor: pointer;
      }
      .resume-item.selected {
        border-color: var(--accent-primary);
        background: rgba(99, 102, 241, 0.14);
      }
      .r-name {
        font-weight: 600;
      }
      .r-meta {
        font-size: 0.78rem;
        color: var(--text-secondary);
        margin: 2px 0 6px;
      }
      .sel-pill {
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 0.76rem;
        font-weight: 600;
        background: rgba(99, 102, 241, 0.2);
        color: #c7d2fe;
        flex-shrink: 0;
      }
      .form-grid-3 {
        display: grid;
        grid-template-columns: 1.4fr 0.7fr 1fr;
        gap: 14px;
      }
      .field {
        display: grid;
        gap: 6px;
        font-size: 0.84rem;
        color: var(--text-secondary);
      }
      .target-header {
        display: grid;
        gap: 10px;
      }
      .target-header h3,
      .sub-block h3 {
        margin: 0;
        font-size: 1rem;
      }
      .cat-pills,
      .chips-row {
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
      }
      .cat-pill,
      .toggle-chip {
        border: 1px solid var(--border-subtle);
        background: rgba(9, 13, 22, 0.65);
        color: var(--text-secondary);
        padding: 6px 12px;
        border-radius: 999px;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
      }
      .cat-pill.active,
      .toggle-chip.selected {
        background: var(--accent-primary);
        border-color: var(--accent-primary);
        color: #fff;
      }
      .profiles-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 11px;
        max-height: 360px;
        overflow-y: auto;
      }
      .profile-tile {
        text-align: left;
        padding: 13px;
        border-radius: 12px;
        border: 1px solid var(--border-subtle);
        background: rgba(9, 13, 22, 0.65);
        color: var(--text-primary);
        display: grid;
        gap: 6px;
        align-content: start;
        cursor: pointer;
      }
      .profile-tile.selected {
        border-color: var(--accent-primary);
        background: rgba(99, 102, 241, 0.16);
      }
      .p-meta {
        display: flex;
        justify-content: space-between;
        font-size: 0.72rem;
        color: #a5b4fc;
        font-weight: 600;
      }
      .p-title {
        font-weight: 700;
        font-size: 0.9rem;
      }
      .p-desc {
        font-size: 0.78rem;
        color: var(--text-secondary);
        line-height: 1.4;
      }
      .loading-gaps {
        padding: 36px;
        text-align: center;
        color: #a5b4fc;
      }
      .gap-summary-box {
        padding: 16px;
        border-radius: 13px;
        background: rgba(99, 102, 241, 0.1);
        border: 1px solid rgba(99, 102, 241, 0.3);
        display: grid;
        gap: 12px;
      }
      .gap-summary-text {
        line-height: 1.55;
        font-size: 0.94rem;
      }
      .mini-label {
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--text-secondary);
        display: block;
        margin-bottom: 6px;
      }
      .chip {
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 0.77rem;
        font-weight: 600;
      }
      .chip.green {
        background: rgba(16, 185, 129, 0.14);
        color: #6ee7b7;
        border: 1px solid rgba(16, 185, 129, 0.3);
      }
      .chip.indigo {
        background: rgba(99, 102, 241, 0.22);
        color: #e0e7ff;
        border: 1px solid rgba(99, 102, 241, 0.45);
        cursor: pointer;
      }
      .sub-block {
        display: grid;
        gap: 10px;
      }
      .gap-cards {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .gap-card {
        text-align: left;
        padding: 13px;
        border-radius: 12px;
        border: 1px solid var(--border-subtle);
        background: rgba(9, 13, 22, 0.65);
        color: var(--text-primary);
        display: grid;
        gap: 6px;
        cursor: pointer;
      }
      .gap-card.selected {
        border-color: var(--accent-primary);
        background: rgba(99, 102, 241, 0.15);
      }
      .gap-card-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
      }
      .gap-topic {
        font-weight: 700;
        font-size: 0.9rem;
      }
      .prio {
        font-size: 0.68rem;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 999px;
      }
      .prio.high {
        background: rgba(244, 63, 94, 0.16);
        color: #fda4af;
      }
      .prio.medium {
        background: rgba(245, 158, 11, 0.16);
        color: #fcd34d;
      }
      .gap-reason {
        font-size: 0.8rem;
        color: var(--text-secondary);
        line-height: 1.4;
      }
      .custom-topic-row {
        display: flex;
        gap: 10px;
      }
      .selected-summary {
        padding: 12px 14px;
        border-radius: 11px;
        background: rgba(9, 13, 22, 0.6);
        border: 1px solid var(--border-subtle);
      }
      .wizard-actions {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding-top: 8px;
        border-top: 1px solid var(--border-subtle);
      }
      @media (max-width: 900px) {
        .form-grid-3,
        .profiles-grid,
        .gap-cards {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class ProfileSetupComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  readonly fundamentalTopics = FUNDAMENTAL_TOPICS;
  readonly step = signal<1 | 2 | 3>(1);
  readonly resumeMode = signal<'file' | 'paste'>('file');
  readonly dragging = signal(false);
  readonly uploading = signal(false);
  readonly analyzingGaps = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');

  readonly resumes = signal<Resume[]>([]);
  readonly profiles = signal<JobProfile[]>([]);
  readonly selectedResumeId = signal<string | null>(null);
  readonly selectedProfileId = signal<string | null>(null);
  readonly selectedCategory = signal<string>('All');
  readonly gapAnalysis = signal<SkillGapAnalysis | null>(null);
  readonly selectedAreas = signal<string[]>([]);

  currentRole = '';
  experienceYears = 2;
  preferredDifficulty: StartingDifficultyLevel = 'Intermediate';
  pasteTitle = '';
  pasteText = '';
  customTopicInput = '';

  readonly categories = computed(() => {
    const cats = Array.from(new Set(this.profiles().map((p) => p.category)));
    return ['All', ...cats];
  });

  readonly filteredProfiles = computed(() => {
    const cat = this.selectedCategory();
    return cat === 'All'
      ? this.profiles()
      : this.profiles().filter((p) => p.category === cat);
  });

  readonly selectedProfile = computed(() =>
    this.profiles().find((p) => p.id === this.selectedProfileId()) ?? null,
  );

  ngOnInit() {
    this.api.getResumes().subscribe({
      next: (list) => {
        this.resumes.set(list);
        if (!this.selectedResumeId() && list.length > 0) {
          this.selectedResumeId.set(list[0].id);
        }
      },
    });

    this.api.getJobProfiles().subscribe({
      next: (list) => {
        this.profiles.set(list);
        if (!this.selectedProfileId() && list.length > 0) {
          this.selectedProfileId.set(list[0].id);
        }
      },
    });

    this.api.getProfileOverview().subscribe({
      next: ({ user }) => {
        this.auth.updateStoredUser(user);
        if (user.currentRole) this.currentRole = user.currentRole;
        if (user.experienceYears !== null) this.experienceYears = user.experienceYears;
        if (user.preferredDifficulty) this.preferredDifficulty = user.preferredDifficulty;
        if (user.primaryResumeId) this.selectedResumeId.set(user.primaryResumeId);
        if (user.targetJobProfileId) this.selectedProfileId.set(user.targetJobProfileId);
        if (user.focusImprovementAreas?.length) {
          this.selectedAreas.set(user.focusImprovementAreas);
        }
      },
    });
  }

  canProceedToGaps(): boolean {
    return this.currentRole.trim().length >= 2 && Boolean(this.selectedProfileId());
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.uploadFile(file);
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.uploadFile(file);
      input.value = '';
    }
  }

  private uploadFile(file: File) {
    this.error.set('');
    this.uploading.set(true);
    this.api.uploadResumeFile(file).subscribe({
      next: (saved) => {
        this.resumes.update((prev) => [saved, ...prev]);
        this.selectedResumeId.set(saved.id);
        this.uploading.set(false);
      },
      error: (err) => {
        this.uploading.set(false);
        this.error.set(err?.error?.message || 'Failed to upload resume.');
      },
    });
  }

  submitPastedResume() {
    this.error.set('');
    this.uploading.set(true);
    this.api
      .uploadResumeText(this.pasteText, this.pasteTitle.trim() || 'Resume.txt')
      .subscribe({
        next: (saved) => {
          this.resumes.update((prev) => [saved, ...prev]);
          this.selectedResumeId.set(saved.id);
          this.pasteTitle = '';
          this.pasteText = '';
          this.resumeMode.set('file');
          this.uploading.set(false);
        },
        error: (err) => {
          this.uploading.set(false);
          this.error.set(err?.error?.message || 'Could not parse resume text.');
        },
      });
  }

  goToGapAnalysis() {
    if (!this.canProceedToGaps()) {
      this.error.set('Please enter your current role and select a target job profile.');
      return;
    }
    this.step.set(3);
    this.runGapAnalysis();
  }

  runGapAnalysis() {
    const profileId = this.selectedProfileId();
    if (!profileId || !this.currentRole.trim()) return;

    this.error.set('');
    this.analyzingGaps.set(true);
    this.api
      .analyzeSkillGaps({
        currentRole: this.currentRole.trim(),
        targetJobProfileId: profileId,
        resumeId: this.selectedResumeId() ?? undefined,
        experienceYears: Number(this.experienceYears) || 0,
      })
      .subscribe({
        next: (analysis) => {
          this.analyzingGaps.set(false);
          this.gapAnalysis.set(analysis);
          const aiTopics = analysis.recommendedImprovements.map((r) => r.topic);
          if (this.selectedAreas().length === 0) {
            this.selectedAreas.set(aiTopics.slice(0, 4));
          } else {
            const merged = Array.from(new Set([...this.selectedAreas(), ...aiTopics.slice(0, 3)]));
            this.selectedAreas.set(merged);
          }
        },
        error: (err) => {
          this.analyzingGaps.set(false);
          this.error.set(err?.error?.message || 'Could not run skill-gap analysis.');
        },
      });
  }

  isAreaSelected(topic: string): boolean {
    return this.selectedAreas().some((t) => t.toLowerCase() === topic.toLowerCase());
  }

  toggleImprovementArea(topic: string) {
    const clean = topic.trim();
    if (!clean) return;
    if (this.isAreaSelected(clean)) {
      this.selectedAreas.update((prev) =>
        prev.filter((t) => t.toLowerCase() !== clean.toLowerCase()),
      );
    } else {
      this.selectedAreas.update((prev) => [...prev, clean]);
    }
  }

  addCustomTopic() {
    const clean = this.customTopicInput.trim();
    if (!clean) return;
    if (!this.isAreaSelected(clean)) {
      this.selectedAreas.update((prev) => [...prev, clean]);
    }
    this.customTopicInput = '';
  }

  saveAndBuildSeries() {
    const profileId = this.selectedProfileId();
    if (!profileId || this.selectedAreas().length === 0) return;

    this.error.set('');
    this.saving.set(true);
    this.api
      .saveProfile({
        currentRole: this.currentRole.trim(),
        targetJobProfileId: profileId,
        experienceYears: Number(this.experienceYears) || 0,
        preferredDifficulty: this.preferredDifficulty,
        primaryResumeId: this.selectedResumeId() ?? undefined,
        focusImprovementAreas: this.selectedAreas(),
        transferableSkills: this.gapAnalysis()?.transferableSkills ?? [],
        skillGapSummary: this.gapAnalysis()?.gapSummary,
      })
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          this.auth.updateStoredUser(res.user);
          void this.router.navigate(['/dashboard']);
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(err?.error?.message || 'Could not save profile.');
        },
      });
  }
}
