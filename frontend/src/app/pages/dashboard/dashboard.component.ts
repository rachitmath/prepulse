import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NavbarComponent } from '../../shared/navbar/navbar.component';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import {
  InterviewSession,
  InterviewType,
  JobProfile,
  PrepRound,
  PrepSeries,
  QuotaStatus,
  Resume,
  StartingDifficultyLevel,
} from '../../core/models/api.models';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, NavbarComponent],
  template: `
    <app-navbar />

    <main class="dash-container">
      <section class="dash-header">
        <div>
          <span class="badge">Interview Preparation Studio</span>
          <h1>Configure Your AI Mock Interview</h1>
          <p class="subtitle">
            Upload your resume, choose the target job profile, and start a live video & screen-share interview.
          </p>
        </div>

        <div class="kpi-strip">
          <div class="kpi-box">
            <div class="kpi-val">{{ completedCount() }}</div>
            <div class="kpi-label">Completed</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-val">{{ averageScore() !== null ? averageScore() + '%' : '—' }}</div>
            <div class="kpi-label">Avg Score</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-val">{{ resumes().length }}</div>
            <div class="kpi-label">Resumes</div>
          </div>
          @if (quota(); as q) {
            <div class="kpi-box">
              <div class="kpi-val">{{ q.interviewsRemaining }}/{{ q.interviewsLimit }}</div>
              <div class="kpi-label">Daily Left</div>
            </div>
          }
        </div>
      </section>

      @if (error()) {
        <div class="error-banner">{{ error() }}</div>
      }

      @if (activeSeries(); as series) {
        <!-- PERSONALIZED INTERVIEW PREP SERIES -->
        <section class="card series-panel">
          <div class="series-head">
            <div>
              <span class="badge">
                Personalized Prep Series • {{ seriesCompletedCount() }} / {{ series.rounds.length }} Rounds Completed
              </span>
              <h2>{{ series.title }}</h2>
              <p class="subtitle-sm">{{ series.summary }}</p>
            </div>
            <div class="series-actions">
              <a routerLink="/profile-setup" class="btn btn-secondary btn-xs">
                Edit Career Profile
              </a>
              <button
                type="button"
                class="btn btn-secondary btn-xs"
                [disabled]="regeneratingSeries()"
                (click)="regenerateSeries()"
              >
                {{ regeneratingSeries() ? 'Regenerating...' : '↻ Regenerate Series' }}
              </button>
            </div>
          </div>

          <div class="series-chips">
            <span class="chips-lbl">Your Focus Gaps:</span>
            @for (area of series.focusAreas; track area) {
              <span class="skill-chip">{{ area }}</span>
            }
          </div>

          <div class="rounds-grid">
            @for (round of series.rounds; track round.id) {
              <div class="round-card" [class.completed]="round.status === 'completed'">
                <div class="round-top">
                  <span class="round-num">
                    Round {{ round.roundNumber }}
                    <span class="round-type-tag" [class.beh]="round.roundType === 'behavioral'">
                      {{ roundTypeLabel(round.roundType) }}
                    </span>
                  </span>
                  @if (round.status === 'completed' && round.score !== null && round.score !== undefined) {
                    <span class="score-pill high">Score {{ round.score }}/100</span>
                  } @else if (round.status === 'in_progress') {
                    <span class="status-pill">In Progress</span>
                  } @else {
                    <span class="round-diff">{{ round.recommendedDifficulty }}</span>
                  }
                </div>

                <div class="round-title">{{ round.title }}</div>
                <div class="round-desc">{{ round.description }}</div>

                @if (round.adaptationReason) {
                  <div class="adapt-note">
                    ⚡ {{ round.adaptationReason }}
                  </div>
                }

                <div class="skills-row">
                  @for (topic of round.focusTopics; track topic) {
                    <span class="skill-chip subtle">{{ topic }}</span>
                  }
                </div>

                <div class="round-foot">
                  <span class="round-q">{{ round.questionCount }} questions</span>
                  @if (round.status === 'completed' && round.interviewSessionId) {
                    <button
                      type="button"
                      class="btn btn-secondary btn-xs"
                      (click)="openReport(round.interviewSessionId)"
                    >
                      View Report
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="btn btn-primary btn-xs"
                      [disabled]="startingRoundId() === round.id"
                      (click)="launchRound(round)"
                    >
                      {{
                        startingRoundId() === round.id
                          ? 'Starting...'
                          : round.status === 'in_progress'
                            ? 'Continue Round'
                            : 'Start Round →'
                      }}
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        </section>
      }

      <div class="adhoc-header">
        <div>
          <h2>Quick Ad-Hoc Interview</h2>
          <p class="subtitle-sm">Want a standalone practice session outside your series? Configure one below.</p>
        </div>
      </div>

      <section class="setup-grid">
        <!-- STEP 1: RESUME UPLOAD -->
        <div class="card panel">
          <div class="panel-head">
            <div>
              <div class="step-tag">Step 1</div>
              <h2>Upload Your Resume</h2>
            </div>
            <div class="mini-tabs">
              <button
                type="button"
                class="mini-tab"
                [class.active]="resumeInputMode() === 'file'"
                (click)="resumeInputMode.set('file')"
              >
                Upload File
              </button>
              <button
                type="button"
                class="mini-tab"
                [class.active]="resumeInputMode() === 'paste'"
                (click)="resumeInputMode.set('paste')"
              >
                Paste Text
              </button>
            </div>
          </div>

          @if (resumeInputMode() === 'file') {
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
                {{ uploadingResume() ? 'Parsing resume with AI...' : 'Drop PDF, DOCX, or TXT resume here' }}
              </div>
              <div class="drop-sub">or click to browse (max 5 MB)</div>
            </label>
          } @else {
            <div class="paste-box">
              <input
                type="text"
                class="input-field"
                [(ngModel)]="pasteTitle"
                placeholder="Resume title (e.g. Senior Backend Resume)"
              />
              <textarea
                class="input-field"
                rows="5"
                [(ngModel)]="pasteText"
                placeholder="Paste your resume summary, experience, and skills here..."
              ></textarea>
              <button
                type="button"
                class="btn btn-secondary"
                [disabled]="uploadingResume() || pasteText.trim().length < 20"
                (click)="submitPastedResume()"
              >
                {{ uploadingResume() ? 'Analyzing...' : 'Save & Analyze Resume' }}
              </button>
            </div>
          }

          <div class="resume-list">
            @if (resumes().length === 0) {
              <div class="empty-hint">
                No resumes uploaded yet. Upload one for personalized questions (or proceed without one).
              </div>
            }

            @for (resume of resumes(); track resume.id) {
              <div
                class="resume-card"
                [class.selected]="selectedResumeId() === resume.id"
                (click)="toggleResume(resume.id)"
              >
                <div class="resume-top">
                  <div>
                    <div class="resume-name">{{ resume.fileName }}</div>
                    <div class="resume-meta">
                      {{ resume.parsedSummary.experienceLevel || 'Parsed' }} •
                      {{ resume.createdAt | date: 'mediumDate' }}
                    </div>
                  </div>
                  <div class="resume-actions">
                    <span class="check-pill">
                      {{ selectedResumeId() === resume.id ? 'Selected' : 'Select' }}
                    </span>
                    <button
                      type="button"
                      class="icon-del"
                      title="Delete resume"
                      (click)="removeResume($event, resume.id)"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                @if (resume.parsedSummary.skills.length) {
                  <div class="skills-row">
                    @for (skill of resume.parsedSummary.skills.slice(0, 6); track skill) {
                      <span class="skill-chip">{{ skill }}</span>
                    }
                  </div>
                }
              </div>
            }
          </div>
        </div>

        <!-- STEP 2: JOB PROFILE SELECTION -->
        <div class="card panel">
          <div class="panel-head">
            <div>
              <div class="step-tag">Step 2</div>
              <h2>Select Job Profile</h2>
            </div>
            <button
              type="button"
              class="btn btn-secondary btn-xs"
              (click)="showCustomProfile.set(!showCustomProfile())"
            >
              {{ showCustomProfile() ? 'Close' : '+ Custom Role' }}
            </button>
          </div>

          @if (showCustomProfile()) {
            <div class="custom-role-form">
              <div class="row-2">
                <input
                  type="text"
                  class="input-field"
                  [(ngModel)]="customTitle"
                  placeholder="Role title (e.g. Brand Strategist or Staff Engineer)"
                />
                <input
                  type="text"
                  class="input-field"
                  [(ngModel)]="customLevel"
                  placeholder="Level (e.g. Senior)"
                />
              </div>
              <input
                type="text"
                class="input-field"
                [(ngModel)]="customCategory"
                placeholder="Industry / Category (e.g. Finance, Marketing, Healthcare, Engineering)"
              />
              <input
                type="text"
                class="input-field"
                [(ngModel)]="customFocus"
                placeholder="Focus areas comma-separated (e.g. Financial Modeling, Forecasting, Stakeholder Comms)"
              />
              <button
                type="button"
                class="btn btn-secondary"
                [disabled]="!customTitle.trim()"
                (click)="createCustomRole()"
              >
                Create Job Profile
              </button>
            </div>
          }

          <div class="category-pills">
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

          <div class="profiles-grid">
            @for (profile of filteredProfiles(); track profile.id) {
              <button
                type="button"
                class="profile-card"
                [class.selected]="selectedProfileId() === profile.id"
                (click)="selectedProfileId.set(profile.id)"
              >
                <div class="profile-top">
                  <span class="profile-cat">{{ profile.category }}</span>
                  <span class="profile-lvl">{{ profile.level }}</span>
                </div>
                <div class="profile-title">{{ profile.title }}</div>
                <div class="profile-desc">{{ profile.description }}</div>
                <div class="skills-row">
                  @for (area of profile.focusAreas.slice(0, 3); track area) {
                    <span class="skill-chip subtle">{{ area }}</span>
                  }
                </div>
              </button>
            }
          </div>
        </div>
      </section>

      <!-- STEP 3: LAUNCH CTA -->
      <section class="card launch-bar">
        <div class="launch-summary">
          <div class="launch-title">Ready to Practice?</div>
          <div class="launch-meta">
            <span>
              <strong>Profile:</strong>
              {{ selectedProfile()?.title || 'Select a job profile' }}
            </span>
            <span>•</span>
            <span>
              <strong>Resume:</strong>
              {{ selectedResume()?.fileName || 'No resume attached (optional)' }}
            </span>
            <span>•</span>
            <span>
              <strong>Adaptive Mode:</strong>
              Starts at {{ startingDifficulty() }} &amp; scales up with confidence
            </span>
          </div>
        </div>

        <div class="launch-controls">
          <div class="level-picker">
            <span class="level-lbl">Round Style</span>
            <div class="level-pills">
              @for (opt of interviewTypeOptions; track opt.value) {
                <button
                  type="button"
                  class="level-pill"
                  [class.active]="selectedInterviewType() === opt.value"
                  (click)="selectedInterviewType.set(opt.value)"
                >
                  {{ opt.label }}
                </button>
              }
            </div>
          </div>

          <div class="level-picker">
            <span class="level-lbl">Expertise</span>
            <div class="level-pills">
              @for (lvl of difficultyOptions; track lvl) {
                <button
                  type="button"
                  class="level-pill"
                  [class.active]="startingDifficulty() === lvl"
                  (click)="startingDifficulty.set(lvl)"
                >
                  {{ lvl }}
                </button>
              }
            </div>
          </div>

          <label class="q-select">
            <span>Questions</span>
            <select class="input-field select-compact" [(ngModel)]="questionCount">
              <option [ngValue]="3">3 Questions (Quick)</option>
              <option [ngValue]="5">5 Questions (Standard)</option>
              <option [ngValue]="7">7 Questions (Deep Dive)</option>
            </select>
          </label>

          <button
            type="button"
            class="btn btn-primary launch-btn"
            [disabled]="!selectedProfileId() || startingInterview()"
            (click)="startMyAiInterview()"
          >
            {{ startingInterview() ? 'Preparing Room...' : 'Start my AI interview' }}
          </button>
        </div>
      </section>

      <!-- INTERVIEW HISTORY -->
      <section class="card history-panel">
        <div class="panel-head">
          <div>
            <h2>Your Interview History</h2>
            <p class="subtitle-sm">Review past AI interview scores, feedback, and study topics.</p>
          </div>
        </div>

        @if (interviews().length === 0) {
          <div class="empty-hint">
            You haven't completed an interview yet. Select a role above and click "Start my AI interview".
          </div>
        } @else {
          <div class="history-list">
            @for (session of interviews(); track session.id) {
              <div class="history-row">
                <div class="history-main">
                  <div class="history-title">{{ session.jobProfile.title }}</div>
                  <div class="history-meta">
                    {{ session.createdAt | date: 'medium' }}
                    @if (session.resume) {
                      • Resume: {{ session.resume.fileName }}
                    }
                    • {{ session.totalQuestions }} questions
                    @if (session.startingDifficulty) {
                      • Level: {{ session.startingDifficulty }}
                      @if (session.currentDifficulty && session.currentDifficulty !== session.startingDifficulty) {
                        → {{ session.currentDifficulty }}
                      }
                    }
                  </div>
                </div>

                <div class="history-right">
                  @if (session.status === 'completed' && session.overallScore !== null && session.overallScore !== undefined) {
                    <span
                      class="score-pill"
                      [class.high]="session.overallScore >= 80"
                      [class.mid]="session.overallScore >= 60 && session.overallScore < 80"
                      [class.low]="session.overallScore < 60"
                    >
                      Score: {{ session.overallScore }}/100
                    </span>
                    <button
                      type="button"
                      class="btn btn-secondary btn-xs"
                      (click)="openReport(session.id)"
                    >
                      View Score & Topics
                    </button>
                  } @else {
                    <span class="status-pill">{{ session.status === 'in_progress' ? 'In Progress' : 'Ready' }}</span>
                    <button
                      type="button"
                      class="btn btn-primary btn-xs"
                      (click)="openRoom(session.id)"
                    >
                      Resume Room
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        }
      </section>
    </main>
  `,
  styles: [
    `
      .dash-container {
        max-width: 1280px;
        margin: 0 auto;
        padding: 28px 24px 64px;
        display: grid;
        gap: 24px;
      }
      .dash-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: 24px;
        flex-wrap: wrap;
      }
      .dash-header h1 {
        margin: 12px 0 6px;
        font-size: clamp(1.6rem, 2.8vw, 2.25rem);
        letter-spacing: -0.02em;
      }
      .subtitle,
      .subtitle-sm {
        margin: 0;
        color: var(--text-secondary);
        font-size: 0.96rem;
      }
      .subtitle-sm {
        font-size: 0.86rem;
      }
      .kpi-strip {
        display: flex;
        gap: 12px;
      }
      .kpi-box {
        padding: 12px 18px;
        border-radius: 14px;
        background: var(--bg-glass);
        border: 1px solid var(--border-subtle);
        min-width: 96px;
        text-align: center;
      }
      .kpi-val {
        font-size: 1.35rem;
        font-weight: 800;
        color: #c7d2fe;
      }
      .kpi-label {
        font-size: 0.74rem;
        color: var(--text-secondary);
      }
      .setup-grid {
        display: grid;
        grid-template-columns: 0.95fr 1.25fr;
        gap: 22px;
        align-items: start;
      }
      .panel {
        padding: 22px;
        display: grid;
        gap: 16px;
      }
      .panel-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
      }
      .panel-head h2 {
        margin: 2px 0 0;
        font-size: 1.15rem;
      }
      .step-tag {
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #818cf8;
      }
      .mini-tabs {
        display: flex;
        gap: 4px;
        background: rgba(9, 13, 22, 0.85);
        border: 1px solid var(--border-subtle);
        border-radius: 9px;
        padding: 3px;
      }
      .mini-tab {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        padding: 5px 10px;
        border-radius: 7px;
        font-size: 0.78rem;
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
        text-align: center;
        gap: 6px;
        padding: 28px 16px;
        border-radius: 14px;
        border: 1.5px dashed rgba(99, 102, 241, 0.45);
        background: rgba(99, 102, 241, 0.06);
        cursor: pointer;
        transition: all 0.16s ease;
      }
      .dropzone:hover,
      .dropzone.dragging {
        border-color: var(--accent-primary);
        background: rgba(99, 102, 241, 0.13);
      }
      .drop-icon {
        font-size: 1.8rem;
      }
      .drop-title {
        font-weight: 600;
        font-size: 0.94rem;
      }
      .drop-sub {
        font-size: 0.8rem;
        color: var(--text-secondary);
      }
      .paste-box,
      .custom-role-form {
        display: grid;
        gap: 10px;
      }
      .row-2 {
        display: grid;
        grid-template-columns: 1.3fr 0.7fr;
        gap: 10px;
      }
      .resume-list {
        display: grid;
        gap: 10px;
        max-height: 360px;
        overflow-y: auto;
      }
      .resume-card {
        padding: 13px 14px;
        border-radius: 12px;
        border: 1px solid var(--border-subtle);
        background: rgba(9, 13, 22, 0.6);
        cursor: pointer;
        display: grid;
        gap: 10px;
        transition: all 0.15s ease;
      }
      .resume-card:hover {
        border-color: rgba(99, 102, 241, 0.5);
      }
      .resume-card.selected {
        border-color: var(--accent-primary);
        background: rgba(99, 102, 241, 0.13);
      }
      .resume-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }
      .resume-name {
        font-weight: 600;
        font-size: 0.92rem;
      }
      .resume-meta {
        font-size: 0.77rem;
        color: var(--text-secondary);
        margin-top: 2px;
      }
      .resume-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .check-pill {
        font-size: 0.74rem;
        font-weight: 600;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(99, 102, 241, 0.2);
        color: #c7d2fe;
      }
      .icon-del {
        border: none;
        background: transparent;
        color: var(--text-muted);
        cursor: pointer;
        font-size: 0.85rem;
        padding: 4px;
      }
      .icon-del:hover {
        color: #fda4af;
      }
      .skills-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .skill-chip {
        padding: 3px 8px;
        border-radius: 6px;
        font-size: 0.73rem;
        font-weight: 500;
        background: rgba(16, 185, 129, 0.12);
        color: #6ee7b7;
        border: 1px solid rgba(16, 185, 129, 0.25);
      }
      .skill-chip.subtle {
        background: rgba(148, 163, 184, 0.1);
        color: var(--text-secondary);
        border-color: var(--border-subtle);
      }
      .category-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .cat-pill {
        border: 1px solid var(--border-subtle);
        background: rgba(9, 13, 22, 0.6);
        color: var(--text-secondary);
        padding: 5px 11px;
        border-radius: 999px;
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
      }
      .cat-pill.active {
        background: var(--accent-primary);
        border-color: var(--accent-primary);
        color: #fff;
      }
      .profiles-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
        max-height: 430px;
        overflow-y: auto;
        padding-right: 4px;
      }
      .profile-card {
        text-align: left;
        padding: 14px;
        border-radius: 13px;
        border: 1px solid var(--border-subtle);
        background: rgba(9, 13, 22, 0.65);
        color: var(--text-primary);
        cursor: pointer;
        display: grid;
        gap: 8px;
        align-content: start;
        transition: all 0.15s ease;
      }
      .profile-card:hover {
        border-color: rgba(99, 102, 241, 0.5);
      }
      .profile-card.selected {
        border-color: var(--accent-primary);
        background: rgba(99, 102, 241, 0.15);
        box-shadow: 0 0 0 1px rgba(99, 102, 241, 0.45);
      }
      .profile-top {
        display: flex;
        justify-content: space-between;
        font-size: 0.73rem;
        font-weight: 600;
      }
      .profile-cat {
        color: #a5b4fc;
      }
      .profile-lvl {
        color: var(--text-secondary);
      }
      .profile-title {
        font-weight: 700;
        font-size: 0.94rem;
        line-height: 1.3;
      }
      .profile-desc {
        font-size: 0.8rem;
        color: var(--text-secondary);
        line-height: 1.45;
      }
      .launch-bar {
        padding: 20px 24px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 20px;
        flex-wrap: wrap;
        border-color: rgba(99, 102, 241, 0.35);
      }
      .launch-title {
        font-size: 1.08rem;
        font-weight: 700;
      }
      .launch-meta {
        margin-top: 4px;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        color: var(--text-secondary);
        font-size: 0.87rem;
      }
      .launch-controls {
        display: flex;
        align-items: center;
        gap: 14px;
        flex-wrap: wrap;
      }
      .q-select {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.84rem;
        color: var(--text-secondary);
      }
      .level-picker {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .level-lbl {
        font-size: 0.84rem;
        color: var(--text-secondary);
      }
      .level-pills {
        display: flex;
        gap: 4px;
        padding: 4px;
        border-radius: 10px;
        background: rgba(9, 13, 22, 0.85);
        border: 1px solid var(--border-subtle);
      }
      .level-pill {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        padding: 6px 10px;
        border-radius: 7px;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
      }
      .level-pill.active {
        background: var(--accent-primary);
        color: #fff;
      }
      .select-compact {
        width: auto;
        padding: 9px 12px;
      }
      .launch-btn {
        padding: 13px 26px;
        font-size: 1rem;
      }
      .history-panel {
        padding: 22px;
        display: grid;
        gap: 16px;
      }
      .history-list {
        display: grid;
        gap: 10px;
      }
      .history-row {
        padding: 14px 16px;
        border-radius: 12px;
        background: rgba(9, 13, 22, 0.6);
        border: 1px solid var(--border-subtle);
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
      }
      .history-title {
        font-weight: 600;
        font-size: 0.95rem;
      }
      .history-meta {
        margin-top: 3px;
        font-size: 0.8rem;
        color: var(--text-secondary);
      }
      .history-right {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .score-pill,
      .status-pill {
        padding: 5px 11px;
        border-radius: 999px;
        font-size: 0.8rem;
        font-weight: 700;
      }
      .score-pill.high {
        background: rgba(16, 185, 129, 0.16);
        color: #6ee7b7;
      }
      .score-pill.mid {
        background: rgba(245, 158, 11, 0.16);
        color: #fcd34d;
      }
      .score-pill.low {
        background: rgba(244, 63, 94, 0.16);
        color: #fda4af;
      }
      .status-pill {
        background: rgba(99, 102, 241, 0.16);
        color: #c7d2fe;
      }
      .btn-xs {
        padding: 7px 12px;
        font-size: 0.8rem;
      }
      .series-panel {
        padding: 24px;
        display: grid;
        gap: 16px;
        border-color: rgba(99, 102, 241, 0.35);
      }
      .series-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        flex-wrap: wrap;
      }
      .series-head h2 {
        margin: 10px 0 4px;
        font-size: 1.3rem;
      }
      .series-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .series-chips {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 7px;
      }
      .chips-lbl {
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--text-secondary);
      }
      .rounds-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
        gap: 12px;
      }
      .round-card {
        padding: 15px;
        border-radius: 13px;
        border: 1px solid var(--border-subtle);
        background: rgba(9, 13, 22, 0.7);
        display: grid;
        gap: 9px;
        align-content: space-between;
      }
      .round-card.completed {
        border-color: rgba(16, 185, 129, 0.4);
        background: rgba(16, 185, 129, 0.06);
      }
      .round-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
      }
      .round-num {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.74rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #818cf8;
      }
      .round-type-tag {
        padding: 2px 6px;
        border-radius: 999px;
        font-size: 0.66rem;
        text-transform: none;
        letter-spacing: 0;
        background: rgba(148, 163, 184, 0.14);
        color: var(--text-secondary);
      }
      .round-type-tag.beh {
        background: rgba(236, 72, 153, 0.16);
        color: #f9a8d4;
      }
      .round-diff {
        font-size: 0.73rem;
        color: var(--text-secondary);
        font-weight: 600;
      }
      .round-title {
        font-weight: 700;
        font-size: 0.95rem;
      }
      .round-desc {
        font-size: 0.8rem;
        color: var(--text-secondary);
        line-height: 1.45;
      }
      .adapt-note {
        padding: 6px 9px;
        border-radius: 8px;
        background: rgba(245, 158, 11, 0.12);
        border: 1px solid rgba(245, 158, 11, 0.3);
        color: #fde68a;
        font-size: 0.74rem;
        line-height: 1.35;
      }
      .round-foot {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-top: 6px;
        border-top: 1px solid rgba(148, 163, 184, 0.12);
      }
      .round-q {
        font-size: 0.76rem;
        color: var(--text-secondary);
      }
      .adhoc-header h2 {
        margin: 4px 0 2px;
        font-size: 1.15rem;
      }
      .empty-hint {
        padding: 18px;
        border-radius: 12px;
        text-align: center;
        color: var(--text-secondary);
        font-size: 0.88rem;
        background: rgba(9, 13, 22, 0.45);
        border: 1px dashed var(--border-subtle);
      }
      @media (max-width: 980px) {
        .setup-grid {
          grid-template-columns: 1fr;
        }
        .profiles-grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly resumes = signal<Resume[]>([]);
  readonly profiles = signal<JobProfile[]>([]);
  readonly interviews = signal<InterviewSession[]>([]);
  readonly activeSeries = signal<PrepSeries | null>(null);
  readonly quota = signal<QuotaStatus | null>(null);
  readonly regeneratingSeries = signal(false);
  readonly startingRoundId = signal<string | null>(null);

  readonly selectedResumeId = signal<string | null>(null);
  readonly selectedProfileId = signal<string | null>(null);
  readonly startingDifficulty = signal<StartingDifficultyLevel>('Intermediate');
  readonly difficultyOptions: StartingDifficultyLevel[] = [
    'Beginner',
    'Intermediate',
    'Professional',
  ];
  readonly selectedInterviewType = signal<InterviewType>('mixed');
  readonly interviewTypeOptions: Array<{ value: InterviewType; label: string }> = [
    { value: 'mixed', label: 'Balanced' },
    { value: 'behavioral', label: 'Behavioral & Story' },
    { value: 'technical', label: 'Domain / Tech' },
  ];
  readonly selectedCategory = signal<string>('All');
  readonly resumeInputMode = signal<'file' | 'paste'>('file');
  readonly dragging = signal(false);
  readonly uploadingResume = signal(false);
  readonly startingInterview = signal(false);
  readonly showCustomProfile = signal(false);
  readonly error = signal('');

  questionCount = 5;
  pasteTitle = '';
  pasteText = '';
  customTitle = '';
  customCategory = 'General';
  customLevel = 'Senior';
  customFocus = '';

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

  readonly selectedResume = computed(() =>
    this.resumes().find((r) => r.id === this.selectedResumeId()) ?? null,
  );

  readonly completedCount = computed(
    () => this.interviews().filter((s) => s.status === 'completed').length,
  );

  readonly seriesCompletedCount = computed(() => {
    const rounds = this.activeSeries()?.rounds || [];
    return rounds.filter((r) => r.status === 'completed').length;
  });

  readonly averageScore = computed(() => {
    const scored = this.interviews().filter(
      (s) => s.status === 'completed' && typeof s.overallScore === 'number',
    );
    if (!scored.length) return null;
    const total = scored.reduce((sum, s) => sum + (s.overallScore ?? 0), 0);
    return Math.round(total / scored.length);
  });

  ngOnInit() {
    this.loadDashboardData();
  }

  loadDashboardData() {
    this.api.getResumes().subscribe({
      next: (list) => {
        this.resumes.set(list);
        if (!this.selectedResumeId() && list.length > 0) {
          this.selectedResumeId.set(list[0].id);
        }
      },
      error: (err) => this.error.set(err?.error?.message || 'Failed to load resumes.'),
    });

    this.api.getJobProfiles().subscribe({
      next: (list) => {
        this.profiles.set(list);
        if (!this.selectedProfileId() && list.length > 0) {
          this.selectedProfileId.set(list[0].id);
        }
      },
      error: (err) => this.error.set(err?.error?.message || 'Failed to load job profiles.'),
    });

    this.api.getInterviews().subscribe({
      next: (list) => this.interviews.set(list),
      error: () => {},
    });

    this.api.getProfileOverview().subscribe({
      next: (res) => {
        this.auth.updateStoredUser(res.user);
        this.activeSeries.set(res.activeSeries);
        if (res.quota) {
          this.quota.set(res.quota);
        }
        if (res.user.primaryResumeId) {
          this.selectedResumeId.set(res.user.primaryResumeId);
        }
        if (res.user.targetJobProfileId) {
          this.selectedProfileId.set(res.user.targetJobProfileId);
        }
        if (res.user.preferredDifficulty) {
          this.startingDifficulty.set(res.user.preferredDifficulty);
        }
      },
      error: () => {},
    });
  }

  regenerateSeries() {
    this.error.set('');
    this.regeneratingSeries.set(true);
    this.api.regeneratePrepSeries().subscribe({
      next: (res) => {
        this.regeneratingSeries.set(false);
        this.activeSeries.set(res.activeSeries);
        if (res.quota) {
          this.quota.set(res.quota);
        }
      },
      error: (err) => {
        this.regeneratingSeries.set(false);
        this.error.set(err?.error?.message || 'Failed to regenerate prep series.');
      },
    });
  }

  launchRound(round: PrepRound) {
    this.error.set('');
    this.startingRoundId.set(round.id);
    this.api.startPrepRound(round.id).subscribe({
      next: (res) => {
        this.startingRoundId.set(null);
        void this.router.navigate(['/interview', res.session.id]);
      },
      error: (err) => {
        this.startingRoundId.set(null);
        this.error.set(err?.error?.message || 'Could not start interview round.');
      },
    });
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.uploadFile(file);
    }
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
    this.uploadingResume.set(true);
    this.api.uploadResumeFile(file).subscribe({
      next: (saved) => {
        this.resumes.update((prev) => [saved, ...prev]);
        this.selectedResumeId.set(saved.id);
        this.uploadingResume.set(false);
      },
      error: (err) => {
        this.uploadingResume.set(false);
        this.error.set(err?.error?.message || 'Failed to upload resume.');
      },
    });
  }

  submitPastedResume() {
    this.error.set('');
    this.uploadingResume.set(true);
    this.api
      .uploadResumeText(this.pasteText, this.pasteTitle.trim() || 'Pasted Resume.txt')
      .subscribe({
        next: (saved) => {
          this.resumes.update((prev) => [saved, ...prev]);
          this.selectedResumeId.set(saved.id);
          this.pasteTitle = '';
          this.pasteText = '';
          this.resumeInputMode.set('file');
          this.uploadingResume.set(false);
        },
        error: (err) => {
          this.uploadingResume.set(false);
          this.error.set(err?.error?.message || 'Could not parse resume text.');
        },
      });
  }

  toggleResume(id: string) {
    this.selectedResumeId.set(this.selectedResumeId() === id ? null : id);
  }

  removeResume(event: Event, id: string) {
    event.stopPropagation();
    this.api.deleteResume(id).subscribe({
      next: () => {
        this.resumes.update((prev) => prev.filter((r) => r.id !== id));
        if (this.selectedResumeId() === id) {
          this.selectedResumeId.set(null);
        }
      },
    });
  }

  createCustomRole() {
    const areas = this.customFocus
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    this.api
      .createJobProfile({
        title: this.customTitle.trim(),
        category: this.customCategory.trim() || 'General',
        level: this.customLevel.trim() || 'Mid-Level',
        description: `Custom interview preparation track for ${this.customTitle.trim()}.`,
        focusAreas:
          areas.length >= 2
            ? areas
            : ['Core Domain Expertise', 'Problem Solving & Execution'],
      })
      .subscribe({
        next: (created) => {
          this.profiles.update((prev) => [...prev, created]);
          this.selectedProfileId.set(created.id);
          this.selectedCategory.set('All');
          this.customTitle = '';
          this.customCategory = 'General';
          this.customFocus = '';
          this.showCustomProfile.set(false);
        },
        error: (err) => this.error.set(err?.error?.message || 'Failed to create job profile.'),
      });
  }

  roundTypeLabel(type?: InterviewType): string {
    if (type === 'behavioral') return 'Behavioral';
    if (type === 'technical') return 'Technical';
    return 'Mixed';
  }

  startMyAiInterview() {
    const profileId = this.selectedProfileId();
    if (!profileId) return;

    const chosenProfile = this.selectedProfile();
    const resolvedType: InterviewType =
      chosenProfile?.category?.trim().toLowerCase() === 'behavioral'
        ? 'behavioral'
        : this.selectedInterviewType();

    this.error.set('');
    this.startingInterview.set(true);
    this.api
      .createInterview({
        jobProfileId: profileId,
        resumeId: this.selectedResumeId() ?? undefined,
        totalQuestions: this.questionCount,
        startingDifficulty: this.startingDifficulty(),
        interviewType: resolvedType,
      })
      .subscribe({
        next: (session) => {
          this.startingInterview.set(false);
          void this.router.navigate(['/interview', session.id]);
        },
        error: (err) => {
          this.startingInterview.set(false);
          this.error.set(err?.error?.message || 'Failed to create interview session.');
        },
      });
  }

  openRoom(id: string) {
    void this.router.navigate(['/interview', id]);
  }

  openReport(id: string) {
    void this.router.navigate(['/report', id]);
  }
}
